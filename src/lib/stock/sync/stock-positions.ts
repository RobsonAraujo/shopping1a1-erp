import { prisma } from "@/lib/db/db";
import { Prisma } from "@/generated/prisma";
import { logServerError } from "@/lib/infra/server-public-error";
import { fetchAllUserItemIds, fetchItemsByIdsBatched } from "@/lib/mercadolibre/api";
import { mapWithConcurrency } from "@/lib/mercadolibre/concurrency";
import {
  collectInventoryIdsFromItem,
  isFulfillmentListing,
} from "@/lib/mercadolibre/fulfillment/fulfillment-stock";
import { itemUserProductId } from "@/lib/mercadolibre/listings/listing-sync";
import type { ItemBody } from "@/lib/mercadolibre/types";
import {
  combineStockItemReads,
  fetchFulfillmentStockStrict,
  fetchUserProductStock,
  type FulfillmentRead,
  type UserProductStockRead,
} from "@/lib/stock/sync/stock-ml-read";
import { alignStockPrimaries } from "@/lib/products/listing-groups/listing-groups";
import {
  accountFullArrivals,
  confirmFullRead,
  loadFullAccountPreview,
  type FullAccountRead,
} from "@/lib/stock/sync/stock-full-inbound";
import { ensureStockItemsForItems } from "@/lib/stock/stock-items";

/**
 * Lê do ML o depósito e o Full de cada item de estoque e grava em
 * `StockItemMlPosition`. Na mesma rodada, a conta do Full
 * (`stock-full-inbound.ts`) transforma em "Entrou no Full" a subida do Full
 * que as vendas não explicam: o galpão baixa sozinho, sem registrar envio. A
 * volta do Full continua registrada por vocês ("Voltou do Full").
 *
 * Custo: 1 `/items/bulk` a cada 20 anúncios, 1 `/user-products/{UP}/stock`
 * por UP e 1 `/inventories/{id}/stock/fulfillment` por inventário Full. A
 * cota do app ML é compartilhada entre todos os clientes: concorrência baixa,
 * e a leitura completa não roda em segundo plano fora do Estoque (ver
 * `stock-sync.ts`).
 */

const READ_CONCURRENCY = 5;

export type PositionsProgress = { done: number; total: number };

export type RefreshPositionsResult = {
  read: number;
  failed: number;
  sellerNodeIds: string[];
  stockItemIds: string[];
  /** Unidades que entraram no Full vindas do galpão nesta leitura. */
  fullArrivedUnits: number;
};

type StockItemTarget = {
  id: string;
  userProductIds: string[];
  inventoryIds: string[];
  hasFull: boolean;
};

function errorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.slice(0, 300);
}

async function loadTargets(
  organizationId: string,
  stockItemIds: string[] | null,
  itemsById: Map<string, ItemBody>,
): Promise<StockItemTarget[]> {
  const stockItems = await prisma.stockItem.findMany({
    where: {
      organizationId,
      ...(stockItemIds ? { id: { in: stockItemIds } } : {}),
    },
    select: {
      id: true,
      userProductId: true,
      listings: { select: { mlItemId: true, userProductId: true } },
    },
  });
  return stockItems.map((s) => {
    const ups = new Set<string>();
    if (s.userProductId) ups.add(s.userProductId);
    const inventories = new Set<string>();
    let hasFull = false;
    for (const listing of s.listings) {
      if (listing.userProductId) ups.add(listing.userProductId);
      const item = itemsById.get(listing.mlItemId);
      if (!item) continue;
      const up = itemUserProductId(item);
      if (up) ups.add(up);
      if (isFulfillmentListing(item)) {
        hasFull = true;
        for (const inv of collectInventoryIdsFromItem(item)) inventories.add(inv);
      }
    }
    return { id: s.id, userProductIds: [...ups], inventoryIds: [...inventories], hasFull };
  });
}

/** Lê e grava as posições do ML. `stockItemIds = null` lê todos os itens da organização. */
export async function refreshStockPositions(input: {
  organizationId: string;
  accessToken: string;
  stockItemIds: string[] | null;
  signal?: AbortSignal;
  onProgress?: (progress: PositionsProgress) => void;
}): Promise<RefreshPositionsResult> {
  const { organizationId, accessToken, signal } = input;

  // Anúncios dos itens pedidos: logística e inventário Full vêm do /items.
  const listingRows = await prisma.listing.findMany({
    where: {
      organizationId,
      stockItemId: input.stockItemIds ? { in: input.stockItemIds } : { not: null },
    },
    select: { mlItemId: true },
  });
  const items = await fetchItemsByIdsBatched(
    accessToken,
    listingRows.map((l) => l.mlItemId),
  );
  // Mantém `Listing` em dia (status, UP) e liga anúncio novo que apareceu.
  await ensureStockItemsForItems(organizationId, items);
  const itemsById = new Map(items.map((item) => [item.id, item]));

  const targets = await loadTargets(organizationId, input.stockItemIds, itemsById);
  const total = targets.length;
  let done = 0;
  input.onProgress?.({ done, total });

  // Dedup de UP/inventário compartilhados entre itens (raro, mas barato).
  const upReads = new Map<string, Promise<UserProductStockRead | null>>();
  const invReads = new Map<string, Promise<FulfillmentRead>>();
  const readUp = (up: string) => {
    let p = upReads.get(up);
    if (!p) {
      p = fetchUserProductStock(accessToken, up, signal);
      upReads.set(up, p);
    }
    return p;
  };
  const readInv = (inv: string) => {
    let p = invReads.get(inv);
    if (!p) {
      p = fetchFulfillmentStockStrict(accessToken, inv, signal);
      invReads.set(inv, p);
    }
    return p;
  };

  const sellerNodes = new Set<string>();
  let failed = 0;
  const fullPreview = await loadFullAccountPreview(organizationId, targets.map((t) => t.id));
  const fullReads: FullAccountRead[] = [];

  await mapWithConcurrency(targets, READ_CONCURRENCY, async (target) => {
    signal?.throwIfAborted();
    const readAt = new Date();
    try {
      const [ups, fulfillment] = await Promise.all([
        Promise.all(target.userProductIds.map(readUp)),
        Promise.all(target.inventoryIds.map(readInv)),
      ]);
      const userProducts = ups.filter((u): u is UserProductStockRead => u != null);
      let read = combineStockItemReads({ userProducts, fulfillment, hasFull: target.hasFull });
      // O Full subiu além do que as vendas explicam: confirma com mais leituras antes da conta.
      let confirmed = false;
      if (read.fullTotalQty != null && target.inventoryIds.length > 0 && fullPreview.risen(target.id, read.fullTotalQty)) {
        read = await confirmFullRead({
          first: read,
          userProducts,
          inventoryIds: target.inventoryIds,
          hasFull: target.hasFull,
          readInventory: (inventoryId) => fetchFulfillmentStockStrict(accessToken, inventoryId, signal),
        });
        confirmed = true;
      }
      for (const node of read.sellerNodeIds) sellerNodes.add(node);
      const data = {
        depositQty: read.depositQty,
        fullAvailableQty: read.fullAvailableQty,
        fullTransferQty: read.fullTransferQty,
        fullOtherQty: read.fullOtherQty,
        fullWithdrawalQty: read.fullWithdrawalQty,
        fullLostQty: read.fullLostQty,
        fullTotalQty: read.fullTotalQty,
        fullUnavailableDetail: read.fullUnavailableDetail ?? Prisma.DbNull,
        fetchedAt: readAt,
        error: null,
      };
      await prisma.stockItemMlPosition.upsert({
        where: { stockItemId: target.id },
        create: { stockItemId: target.id, organizationId, ...data },
        update: data,
      });
      if (read.fullTotalQty != null) fullReads.push({ stockItemId: target.id, totalNow: read.fullTotalQty, confirmed });
    } catch (err) {
      if (signal?.aborted) throw err;
      failed += 1;
      await prisma.stockItemMlPosition.upsert({
        where: { stockItemId: target.id },
        create: { stockItemId: target.id, organizationId, error: errorMessage(err) },
        update: { error: errorMessage(err) },
      });
    } finally {
      done += 1;
      input.onProgress?.({ done, total });
    }
  });

  let fullArrivedUnits = 0;
  try {
    fullArrivedUnits = (await accountFullArrivals({ organizationId, reads: fullReads })).arrivedUnits;
  } catch (err) {
    // A conta do Full nunca derruba a leitura: a próxima leitura refaz a conta.
    logServerError("[stock/positions] conta do Full", err);
  }

  return {
    read: total - failed,
    failed,
    sellerNodeIds: [...sellerNodes],
    stockItemIds: targets.map((t) => t.id),
    fullArrivedUnits,
  };
}

/**
 * Anúncio novo (ativo ou pausado) que ainda não virou item de estoque: lê e
 * liga. Sem isto, um produto recém-anunciado só apareceria no Estoque na
 * primeira venda, e não daria para registrar a entrada dele antes.
 *
 * Também é a base das opções de venda (`listing-groups.ts`): lê de novo os
 * cadastros (Product/Kit) cujo anúncio ainda não tem UP gravado, mesmo
 * encerrados, e no fim alinha o principal de cada item ao anúncio
 * cadastrado (`alignStockPrimaries`).
 *
 * Roda junto com a releitura completa do Estoque (no máximo a cada 2 h, ver
 * `stock-sync.ts`) e, para toda organização, na rodada de vínculo do
 * segundo plano (`maybeLinkListingGroups`, a cada 6 h). Custo: a busca de
 * anúncios do seller (1 chamada a cada 50) e o `/items/bulk` só dos que
 * faltam.
 */
export async function linkNewSellerListings(input: {
  organizationId: string;
  mlUserId: number;
  accessToken: string;
}): Promise<number> {
  const { organizationId, mlUserId, accessToken } = input;
  const [active, paused] = await Promise.all([
    fetchAllUserItemIds(accessToken, mlUserId, { status: "active" }),
    fetchAllUserItemIds(accessToken, mlUserId, { status: "paused" }),
  ]);
  const ids = [...new Set([...active, ...paused])];
  const [linked, kits, products, listingsWithUp] = await Promise.all([
    prisma.listing.findMany({
      where: { organizationId, mlItemId: { in: ids }, stockItemId: { not: null } },
      select: { mlItemId: true },
    }),
    // Kit não vira item (a venda baixa os componentes): não precisa reler.
    prisma.kit.findMany({ where: { organizationId }, select: { mlItemId: true } }),
    prisma.product.findMany({ where: { organizationId }, select: { mlItemId: true } }),
    prisma.listing.findMany({
      where: { organizationId, userProductId: { not: null } },
      select: { mlItemId: true },
    }),
  ]);
  const kitIds = new Set(kits.map((k) => k.mlItemId));
  const known = new Set([...linked.map((r) => r.mlItemId), ...kitIds]);
  const missing = ids.filter((id) => !known.has(id));
  // Cadastro cujo anúncio ainda não tem UP (encerrado, ou nunca lido): entra
  // uma vez para o grupo das opções de venda ficar completo.
  const withUp = new Set(listingsWithUp.map((l) => l.mlItemId));
  const missingSet = new Set(missing);
  const backfill = [...products.map((p) => p.mlItemId), ...kitIds].filter(
    (id) => !withUp.has(id) && !missingSet.has(id),
  );
  const toRead = [...missing, ...backfill];
  if (toRead.length > 0) {
    await ensureStockItemsForItems(organizationId, await fetchItemsByIdsBatched(accessToken, toRead));
  }
  await alignStockPrimaries(organizationId);
  return toRead.length;
}
