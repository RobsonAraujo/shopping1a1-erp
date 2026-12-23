import "server-only";
import { catalogCompetitionConfig } from "@/config/catalog-competition";
import { reportsConfig } from "@/config/reports";
import { Prisma, type CatalogCompetitionSource } from "@/generated/prisma/client";
import { loadLatestCatalogCompetitionSnapshots } from "@/lib/catalog-report/catalog-competition";
import {
  planCatalogStatusWrite,
  type CatalogStatusWrite,
} from "@/lib/catalog-report/status/catalog-status-plan";
import { prisma } from "@/lib/db/db";
import { logServerError } from "@/lib/infra/server-public-error";
import { fetchItemPriceToWin } from "@/lib/mercadolibre/api";
import { mapWithConcurrency } from "@/lib/mercadolibre/concurrency";
import { upsertListingsFromItems } from "@/lib/mercadolibre/listings/listing-sync";
import type { ItemBody, ItemPriceToWinResponse } from "@/lib/mercadolibre/types";

export type CatalogStatusRefreshResult = {
  /** Anúncios de catálogo com `price_to_win` lido e gravado. */
  read: number;
  /** Desses, quantos geraram snapshot (algo mudou). */
  changed: number;
  /** `itemId: mensagem` de quem não deu para ler; o status gravado antes fica. */
  errors: string[];
};

type Deps = {
  fetchPriceToWin: (token: string, itemId: string) => Promise<ItemPriceToWinResponse>;
};

const DEFAULT_DEPS: Deps = {
  fetchPriceToWin: fetchItemPriceToWin,
};

type Read = {
  item: ItemBody;
  payload: Record<string, unknown>;
  write: CatalogStatusWrite;
};

function decimalOrNull(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  return String(value);
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function listingUpdate(organizationId: string, read: Read, polledAt: Date) {
  const { write } = read;
  return prisma.listing.updateMany({
    where: { organizationId, mlItemId: write.mlItemId },
    data: {
      catalogListing: true,
      catalogStatus: write.status,
      catalogSellerPrice: decimalOrNull(write.sellerPrice),
      catalogPriceToWin: decimalOrNull(write.priceToWin),
      catalogPolledAt: polledAt,
      // Vencedor e vantagens são da mesma leitura: sem eles, limpa (não fica o de antes).
      catalogWinnerItemId: write.winnerItemId,
      catalogWinnerPrice: decimalOrNull(write.winnerPrice),
      catalogBoosts: write.boosts ?? Prisma.DbNull,
      ...(write.catalogProductId ? { catalogProductId: write.catalogProductId } : {}),
    },
  });
}

function snapshotRow(
  organizationId: string,
  read: Read,
  polledAt: Date,
  source: CatalogCompetitionSource,
): Prisma.CatalogCompetitionSnapshotCreateManyInput {
  const { write } = read;
  return {
    organizationId,
    mlItemId: write.mlItemId,
    status: write.status,
    sellerPrice: decimalOrNull(write.sellerPrice),
    priceToWin: decimalOrNull(write.priceToWin),
    source,
    snapshotAt: polledAt,
    // Só o que a linha do tempo usa: o payload do ML e o preço do anúncio
    // (reserva quando o payload não traz o preço).
    rawResponse: JSON.parse(
      JSON.stringify({
        priceToWin: read.payload,
        item: { id: read.item.id, price: read.item.price ?? null },
      }),
    ) as Prisma.InputJsonValue,
  };
}

/**
 * Lê a disputa de catálogo (`GET /items/{id}/price_to_win?version=v2`, oficial,
 * só anúncio próprio) dos anúncios de catálogo de `items` e grava em `Listing`
 * (o que as Ações do dia leem: status, preço p/ ganhar, vencedor e vantagens) e
 * o snapshot quando algo mudou. É o único escritor desse
 * status: o "Atualizar" das Ações do dia e o Relatório de catálogo usam este.
 *
 * - Concorrência limitada (`catalogCompetitionConfig.readConcurrency`).
 * - Erro num anúncio não apaga o que havia nele.
 * - As falhas saem num log só por rodada, não um por anúncio.
 * - Não lê as ofertas dos outros vendedores (`/products/{id}/items`): o ML
 *   recusa com 403 PolicyAgent (sondagem de 22/12/2026).
 */
export async function refreshCatalogStatusOfItems(
  organizationId: string,
  token: string,
  items: ItemBody[],
  options: { source: CatalogCompetitionSource; now?: Date; deps?: Partial<Deps> },
): Promise<CatalogStatusRefreshResult> {
  const catalogItems = items.filter((item) => item.catalog_listing === true && Boolean(item.id));
  if (catalogItems.length === 0) return { read: 0, changed: 0, errors: [] };

  const deps: Deps = { ...DEFAULT_DEPS, ...options.deps };
  const polledAt = options.now ?? new Date();
  const timeZone = reportsConfig.catalogCompetitionTimezone;

  // As Ações do dia leem o status em `Listing`: garante a linha (só escreve o que mudou).
  await upsertListingsFromItems(organizationId, catalogItems);
  const latestById = await loadLatestCatalogCompetitionSnapshots(
    organizationId,
    catalogItems.map((item) => item.id),
  );

  const errors: string[] = [];

  const reads = await mapWithConcurrency(
    catalogItems,
    catalogCompetitionConfig.readConcurrency,
    async (item): Promise<Read | null> => {
      try {
        const payload = (await deps.fetchPriceToWin(token, item.id)) as Record<string, unknown>;
        const write = planCatalogStatusWrite({
          item,
          payload,
          latest: latestById[item.id] ?? null,
          polledAt,
          timeZone,
        });
        return { item, payload, write };
      } catch (e) {
        errors.push(`${item.id}: ${errorMessage(e)}`);
        return null;
      }
    },
  );

  const ok = reads.filter((read): read is Read => read !== null);
  const snapshots = ok
    .filter((read) => read.write.recordSnapshot)
    .map((read) => snapshotRow(organizationId, read, polledAt, options.source));
  if (ok.length > 0) {
    await prisma.$transaction([
      ...ok.map((read) => listingUpdate(organizationId, read, polledAt)),
      prisma.catalogCompetitionSnapshot.createMany({ data: snapshots, skipDuplicates: true }),
    ]);
  }

  if (errors.length > 0) {
    logServerError(
      `catalog-status org=${organizationId} unread=${errors.length}/${catalogItems.length}`,
      new Error(errors.slice(0, 5).join("; ")),
    );
  }

  return { read: ok.length, changed: snapshots.length, errors };
}

/**
 * Para quem lê o status de passagem (o "Atualizar" das Ações do dia): falha
 * aqui não derruba o resto da rodada. Devolve quantos anúncios de catálogo
 * ficaram sem leitura.
 */
export async function refreshCatalogStatusBestEffort(
  organizationId: string,
  token: string,
  items: ItemBody[],
): Promise<number> {
  try {
    const result = await refreshCatalogStatusOfItems(organizationId, token, items, {
      source: "manual_poll",
    });
    return result.errors.length;
  } catch (e) {
    logServerError(`catalog-status org=${organizationId}`, e);
    return items.filter((item) => item.catalog_listing === true).length;
  }
}
