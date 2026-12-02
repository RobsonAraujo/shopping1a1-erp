import { reportsConfig } from "@/config/reports";
import {
  deriveStatusFromPriceToWin,
  extractPriceToWin,
  extractSellerPrice,
  loadLatestCatalogCompetitionSnapshots,
  shouldRecordCatalogSnapshot,
} from "@/lib/catalog-report/catalog-competition";
import {
  summarizeCatalogCompetitors,
  type CatalogCompetitionSummary,
} from "@/lib/catalog-report/catalog-competitors";
import { prisma } from "@/lib/db/db";
import {
  fetchAllUserItemIds,
  fetchCatalogProductItems,
  fetchItemPriceToWin,
  fetchItemsByIdsBatched,
} from "@/lib/mercadolibre/api";
import { upsertListingFromItem } from "@/lib/mercadolibre/listings/listing-sync";
import { fromDbSellerId } from "@/lib/mercadolibre/account/seller-id";
import type { ItemBody } from "@/lib/mercadolibre/types";
import { logServerError } from "@/lib/infra/server-public-error";
import { Prisma, type CatalogCompetitionSource } from "@/generated/prisma/client";

export type CatalogPollSource = Extract<
  CatalogCompetitionSource,
  "cron" | "manual_poll"
>;

export type CatalogPollResult = {
  checked: number;
  changed: number;
  errors: string[];
};

function decimalOrNull(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  return String(value);
}

function readCatalogProductId(
  payload: Record<string, unknown>,
  item: ItemBody | undefined,
): string | null {
  const fromPayload = payload.catalog_product_id;
  if (typeof fromPayload === "string" && fromPayload.trim()) return fromPayload.trim();
  const fromItem = item?.catalog_product_id;
  if (typeof fromItem === "string" && fromItem.trim()) return fromItem.trim();
  return null;
}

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
  const itemById = Object.fromEntries(items.map((item) => [item.id, item]));

  const latestSnapshotById = await loadLatestCatalogCompetitionSnapshots(ids);

  let changed = 0;
  const errors: string[] = [];
  const polledAt = new Date();

  for (const itemId of ids) {
    try {
      const raw = await fetchItemPriceToWin(accessToken, itemId);
      const payload = raw as Record<string, unknown>;
      const status = deriveStatusFromPriceToWin(payload);
      const priceToWin = extractPriceToWin(payload);
      const item = itemById[itemId];
      const sellerPrice = extractSellerPrice(payload, item);

      const recordSnapshot = shouldRecordCatalogSnapshot({
        latest: latestSnapshotById[itemId] ?? null,
        polledAt,
        status,
        sellerPrice,
        priceToWin,
        timeZone: reportsConfig.catalogCompetitionTimezone,
      });

      const catalogProductId = readCatalogProductId(payload, item);
      // Concorrentes: só de quem está ganhando (base do "Subir preço no
      // catálogo"). Falha não apaga o que havia: a Central descarta o dado
      // velho pelo `catalogCompetitorsAt`. Fora de "ganhando", zera.
      let competitorFields: {
        catalogCompetitors?: Prisma.InputJsonValue | typeof Prisma.DbNull;
        catalogCompetitorsAt?: Date | null;
      } = {};
      let competitors: CatalogCompetitionSummary | null = null;
      if (status === "winning" && catalogProductId) {
        try {
          const results = await fetchCatalogProductItems(accessToken, catalogProductId);
          competitors = summarizeCatalogCompetitors({
            results,
            ownSellerId: mlUserId,
            myItemId: itemId,
            myLogisticType: item?.shipping?.logistic_type ?? null,
            fetchedAt: new Date(),
          });
          competitorFields = {
            catalogCompetitors: competitors as unknown as Prisma.InputJsonValue,
            catalogCompetitorsAt: new Date(competitors.fetchedAt),
          };
        } catch (e) {
          logServerError(`catalog-competitors item=${itemId} product=${catalogProductId}`, e);
        }
      } else if (status !== "winning") {
        competitorFields = { catalogCompetitors: Prisma.DbNull, catalogCompetitorsAt: null };
      }

      const catalogFields = {
        catalogListing: true,
        catalogStatus: status,
        catalogSellerPrice: decimalOrNull(sellerPrice),
        catalogPriceToWin: decimalOrNull(priceToWin),
        catalogPolledAt: polledAt,
        ...(catalogProductId ? { catalogProductId } : {}),
        ...competitorFields,
      };

      await prisma.$transaction(async (tx) => {
        if (item) {
          // Campos gerais (título/sku/imagem/status) via upsert central —
          // depois, camada extra só com os campos exclusivos de catálogo.
          await upsertListingFromItem(organizationId, item, tx);
          await tx.listing.update({
            where: { mlItemId: itemId },
            data: catalogFields,
          });
        } else {
          // fetchItemsByIdsBatched não trouxe o item pra esse id (raro) —
          // garante a linha existir com os defaults de sempre, sem dado
          // derivado do item que não temos.
          await tx.listing.upsert({
            where: { mlItemId: itemId },
            create: {
              organizationId,
              mlItemId: itemId,
              activeOnMl: true,
              lastSyncedAt: polledAt,
              ...catalogFields,
            },
            update: { lastSyncedAt: polledAt, ...catalogFields },
          });
        }

        if (recordSnapshot) {
          const rawResponse = JSON.parse(
            JSON.stringify({
              priceToWin: payload,
              item: item ?? null,
              // Guardado para calibrar a folga do "Subir preço" com o
              // histórico real (o que o ML fez depois de cada subida).
              ...(competitors ? { competitors } : {}),
            }),
          );
          try {
            await tx.catalogCompetitionSnapshot.create({
              data: {
                organizationId,
                mlItemId: itemId,
                status,
                sellerPrice: decimalOrNull(sellerPrice),
                priceToWin: decimalOrNull(priceToWin),
                source,
                snapshotAt: polledAt,
                rawResponse,
              },
            });
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            if (msg.includes("Unique constraint")) {
              await tx.catalogCompetitionSnapshot.create({
                data: {
                  organizationId,
                  mlItemId: itemId,
                  status,
                  sellerPrice: decimalOrNull(sellerPrice),
                  priceToWin: decimalOrNull(priceToWin),
                  source,
                  snapshotAt: new Date(polledAt.getTime() + 1),
                  rawResponse,
                },
              });
            } else {
              throw e;
            }
          }
        }
      });

      if (recordSnapshot) changed += 1;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(`${itemId}: ${msg}`);
      logServerError(`catalog-competition-poll item=${itemId}`, e);
    }
  }

  return { checked: ids.length, changed, errors };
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
