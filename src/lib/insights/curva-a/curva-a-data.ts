import "server-only";

import { loadOperationalSettings } from "@/lib/configuracoes/operational-settings";
import { prisma } from "@/lib/db/db";
import {
  CURVA_A_PAYLOAD_VERSION,
  curvaAPayloadSchema,
  type CurvaALeftProduct,
  type CurvaAPayload,
  type CurvaAProduct,
} from "@/lib/insights/curva-a/curva-a-payload";
import { resolveCurvaAWindow } from "@/lib/insights/curva-a/curva-a-sales";
import {
  buildStockInsight,
  summarizeReserve,
  type CurvaAReserve,
  type CurvaAStockInsight,
} from "@/lib/insights/curva-a/curva-a-stock";
import { stockReportUnitCostFromProduct } from "@/lib/inventory/inventory-stock-report";
import { toDbSellerId } from "@/lib/mercadolibre/account/seller-id";
import { computeStockPosition } from "@/lib/stock/stock-position";

export type CurvaAProductView = Omit<CurvaAProduct, "lookupIds"> &
  CurvaAStockInsight & { stockUnits: number | null };

export type CurvaAView = Omit<CurvaAPayload, "products" | "leftCurve"> & {
  products: CurvaAProductView[];
  leftCurve: CurvaALeftProduct[];
  reserve: CurvaAReserve;
};

export type CurvaAPageData = {
  /** `null` = ainda não há resultado: a página faz a primeira leitura. */
  view: CurvaAView | null;
  /** O resultado não vai até ontem: a página atualiza em segundo plano. */
  stale: boolean;
};

/**
 * Leitura da página: uma linha pronta e, só dos produtos da curva A, o estoque
 * e o custo de agora. Nenhuma chamada ao Mercado Livre.
 */
export async function loadCurvaAPageData(
  organizationId: string,
  userId: number,
  now: Date = new Date(),
): Promise<CurvaAPageData> {
  const row = await prisma.curvaASnapshot.findUnique({
    where: { organizationId_mlUserId: { organizationId, mlUserId: toDbSellerId(userId) } },
    select: { payload: true, payloadVersion: true },
  });
  const parsed =
    row?.payloadVersion === CURVA_A_PAYLOAD_VERSION
      ? curvaAPayloadSchema.safeParse(row.payload)
      : null;
  if (!parsed?.success) return { view: null, stale: true };

  const payload = parsed.data;
  const products = await withStockInsights(organizationId, payload.products);
  return {
    view: { ...payload, products, reserve: summarizeReserve(products) },
    stale: payload.periodEnd !== resolveCurvaAWindow(now).periodEnd,
  };
}

async function withStockInsights(
  organizationId: string,
  products: CurvaAProduct[],
): Promise<CurvaAProductView[]> {
  const ids = [...new Set(products.flatMap((product) => product.lookupIds))];
  if (ids.length === 0) return [];

  const [stockByListing, costByListing, leadByListing, settings] = await Promise.all([
    loadStockByListing(organizationId, ids),
    loadCostByListing(organizationId, ids),
    loadPurchaseLeadByListing(organizationId, ids),
    loadOperationalSettings(organizationId),
  ]);

  return products.map(({ lookupIds, ...product }) => {
    const stockUnits = sumStock(lookupIds, stockByListing);
    const unitCost = firstKnown(lookupIds, costByListing);
    // Mesma soma do Compras: prazo de compra do produto + prazo de Planejamento.
    const leadTimeDays = (firstKnown(lookupIds, leadByListing) ?? 0) + settings.leadTimeDays;
    return {
      ...product,
      stockUnits,
      ...buildStockInsight({ ...product, stockUnits, unitCost, leadTimeDays }),
    };
  });
}

function firstKnown(ids: string[], byListing: Map<string, number>): number | null {
  for (const id of ids) {
    const value = byListing.get(id);
    if (value !== undefined) return value;
  }
  return null;
}

type ListingStock = { stockItemId: string; total: number | null };

/**
 * Estoque do produto: cada item de estoque conta uma vez, mesmo com vários
 * anúncios. Um item sem leitura deixa o total desconhecido, nunca menor.
 */
function sumStock(ids: string[], byListing: Map<string, ListingStock>): number | null {
  const totals = new Map<string, number | null>();
  for (const id of ids) {
    const stock = byListing.get(id);
    if (stock) totals.set(stock.stockItemId, stock.total);
  }
  if (totals.size === 0) return null;

  let sum = 0;
  for (const total of totals.values()) {
    if (total === null) return null;
    sum += total;
  }
  return sum;
}

async function loadStockByListing(
  organizationId: string,
  ids: string[],
): Promise<Map<string, ListingStock>> {
  const listings = await prisma.listing.findMany({
    where: { organizationId, mlItemId: { in: ids }, stockItemId: { not: null } },
    select: {
      mlItemId: true,
      stockItem: {
        select: {
          id: true,
          balance: { select: { ownQty: true } },
          mlPosition: {
            select: {
              depositQty: true,
              fullAvailableQty: true,
              fullTransferQty: true,
              fullOtherQty: true,
              fullWithdrawalQty: true,
              fullLostQty: true,
              fullTotalQty: true,
              fetchedAt: true,
              error: true,
            },
          },
        },
      },
    },
  });

  const result = new Map<string, ListingStock>();
  for (const { mlItemId, stockItem } of listings) {
    if (!stockItem) continue;
    const ml = stockItem.mlPosition;
    const position = computeStockPosition({
      ownQty: stockItem.balance?.ownQty ?? 0,
      ml: ml ? { ...ml, fullUnavailableDetail: null } : null,
      hasFull: (ml?.fullTotalQty ?? 0) > 0 || (ml?.fullAvailableQty ?? 0) > 0,
    });
    result.set(mlItemId, {
      stockItemId: stockItem.id,
      total: position.alerts.includes("ml_unread") ? null : position.total,
    });
  }
  return result;
}

/** Custo unitário cadastrado, o mesmo do Capital de giro. Custo pendente conta como sem custo. */
async function loadCostByListing(
  organizationId: string,
  ids: string[],
): Promise<Map<string, number>> {
  const products = await prisma.product.findMany({
    where: { organizationId, mlItemId: { in: ids }, needsCostReview: false },
    select: {
      mlItemId: true,
      unitCostNf: true,
      purchaseIcmsPercent: true,
      hasIcmsSt: true,
      purchaseCostWithSt: true,
      ipiPercent: true,
    },
  });

  const result = new Map<string, number>();
  for (const product of products) {
    const cost = stockReportUnitCostFromProduct({
      unitCostNf: Number(product.unitCostNf),
      purchaseIcmsPercent: Number(product.purchaseIcmsPercent),
      hasIcmsSt: product.hasIcmsSt,
      purchaseCostWithSt:
        product.purchaseCostWithSt === null ? null : Number(product.purchaseCostWithSt),
      ipiPercent: Number(product.ipiPercent),
    });
    if (cost !== null && cost > 0) result.set(product.mlItemId, cost);
  }
  return result;
}

async function loadPurchaseLeadByListing(
  organizationId: string,
  ids: string[],
): Promise<Map<string, number>> {
  const rows = await prisma.warehouseStock.findMany({
    where: { organizationId, mlItemId: { in: ids } },
    select: { mlItemId: true, purchaseLeadTimeDays: true },
  });
  return new Map(
    rows.flatMap((row) =>
      row.purchaseLeadTimeDays ? [[row.mlItemId, row.purchaseLeadTimeDays] as const] : [],
    ),
  );
}
