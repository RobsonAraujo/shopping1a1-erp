import "server-only";
import { refreshCatalogStatusOfItems } from "@/lib/catalog-report/status/catalog-status-refresh";
import { prisma } from "@/lib/db/db";
import { fetchAllUserItemIds, fetchItemsByIdsBatched } from "@/lib/mercadolibre/api";
import { upsertListingFromItem } from "@/lib/mercadolibre/listings/listing-sync";
import { fromDbSellerId } from "@/lib/mercadolibre/account/seller-id";
import { logServerError } from "@/lib/infra/server-public-error";
import type { CatalogCompetitionSource } from "@/generated/prisma/client";

export type CatalogPollSource = Extract<
  CatalogCompetitionSource,
  "cron" | "manual_poll"
>;

export type CatalogPollResult = {
  checked: number;
  changed: number;
  errors: string[];
};

/**
 * Anúncio de catálogo que o banco ainda tem como "no ar", mas que saiu da
 * listagem de ativos/pausados do ML (encerrado, inativo, excluído): sem isso
 * ninguém o relê e o status fica velho para sempre. Relê só esses e grava o
 * status real. Só mexe no que é deste seller (org com mais de um seller) e,
 * se o ML não devolver o item, deixa como está. Falha aqui não derruba o poll.
 */
async function reconcileListingsGoneFromMl(
  accessToken: string,
  mlUserId: number,
  organizationId: string,
  liveIds: string[],
): Promise<void> {
  try {
    const stale = await prisma.listing.findMany({
      where: {
        organizationId,
        catalogListing: true,
        activeOnMl: true,
        mlItemId: { notIn: liveIds },
      },
      select: { mlItemId: true },
    });
    if (stale.length === 0) return;

    const staleIds = stale.map((row) => row.mlItemId);
    const items = await fetchItemsByIdsBatched(accessToken, staleIds, 20);
    const own = items.filter((item) => Number(item.seller_id) === mlUserId);
    for (const item of own) {
      await upsertListingFromItem(organizationId, item);
    }
    const returned = new Set(items.map((item) => item.id));
    const missing = staleIds.filter((id) => !returned.has(id));
    if (own.length > 0 || missing.length > 0) {
      console.info(
        `[catalog-poll] org=${organizationId} seller=${mlUserId} reconciled=${own.length} ` +
          `notReturned=${missing.length}${missing.length > 0 ? ` (${missing.slice(0, 10).join(",")})` : ""}`,
      );
    }
  } catch (e) {
    logServerError(`catalog-competition-poll reconcile org=${organizationId}`, e);
  }
}

/**
 * Leitura do seller inteiro para o Relatório de catálogo (desligado, ver
 * `catalogCompetitionConfig.reportEnabled`): lista os anúncios de catálogo
 * ativos e pausados, reconcilia os que saíram do ML e grava o status pelo
 * escritor único (`status/catalog-status-refresh.ts`). As Ações do dia não
 * usam isto: leem o status no próprio "Atualizar".
 */
export async function pollCatalogCompetitionForSeller(
  accessToken: string,
  mlUserId: number,
  organizationId: string,
  source: CatalogPollSource,
  itemIds?: string[],
): Promise<CatalogPollResult> {
  let ids = itemIds ? [...new Set(itemIds.filter(Boolean))] : [];
  if (ids.length === 0) {
    const [activeIds, pausedIds] = await Promise.all([
      fetchAllUserItemIds(accessToken, mlUserId, {
        status: "active",
        catalog_listing: true,
      }),
      fetchAllUserItemIds(accessToken, mlUserId, {
        status: "paused",
        catalog_listing: true,
      }),
    ]);
    ids = [...new Set([...activeIds, ...pausedIds])];
    await reconcileListingsGoneFromMl(accessToken, mlUserId, organizationId, ids);
  }

  if (ids.length === 0) {
    return { checked: 0, changed: 0, errors: [] };
  }

  const items = await fetchItemsByIdsBatched(accessToken, ids, 20);
  const returned = new Set(items.map((item) => item.id));
  const notReturned = ids
    .filter((id) => !returned.has(id))
    .map((id) => `${id}: não veio do /items/bulk`);

  const result = await refreshCatalogStatusOfItems(organizationId, accessToken, items, {
    source,
  });
  return {
    checked: ids.length,
    changed: result.changed,
    errors: [...notReturned, ...result.errors],
  };
}

export type CronSellerBatchEntry = {
  organizationId: string;
  mlUserId: number;
};

/**
 * Lote de sellers de organizações pagantes pra o cron processar nesta
 * execução — os que têm `lastCatalogCronPolledAt` mais antigo (ou nunca
 * processados) primeiro. Sem tabela de cursor: cada execução simplesmente
 * pega os mais "atrasados", o que naturalmente rotaciona por todos os
 * sellers pagantes ao longo do dia e se autocorrige se uma execução falhar
 * no meio (`lastCatalogCronPolledAt` é atualizado mesmo em erro — ver
 * cron/catalog-competition/route.ts).
 */
export async function resolvePayingOrgSellersForCronBatch(
  limit: number,
): Promise<CronSellerBatchEntry[]> {
  const rows = await prisma.organizationMlSeller.findMany({
    where: { organization: { status: { in: ["trialing", "active"] } } },
    select: { organizationId: true, mlUserId: true },
    orderBy: [{ lastCatalogCronPolledAt: { sort: "asc", nulls: "first" } }],
    take: limit,
  });
  // `mlUserId` vem como `bigint` (coluna BIGINT). Converte aqui, na borda do
  // repositório: a rota do cron serializa esse valor em JSON, e `bigint` ali
  // seria TypeError em runtime que o `tsc` não pega.
  return rows.map((row) => ({
    organizationId: row.organizationId,
    mlUserId: fromDbSellerId(row.mlUserId),
  }));
}
