import type { OperationCycleKind } from "@/generated/prisma/client";
import { resolveClosedPeriods } from "@/lib/closed-periods";
import { loadOrMaterializeKanbanColumns } from "@/lib/compras/board/kanban-columns-data";
import { pooledMlStock } from "@/lib/compras/sale-options-fold";
import {
  computeStockPlanningDisplay,
  type StockPlanningDisplay,
} from "@/lib/compras/analysis/stock-planning";
import {
  loadOperationalSettings,
  toStockPlanningValues,
} from "@/lib/configuracoes/operational-settings";
import { prisma } from "@/lib/db/db";
import {
  buildListingSales,
  unitsSoldSince,
  type ListingSales,
} from "@/lib/items/listing-sales";
import { buildSaleSplit, type SaleSplit } from "@/lib/items/sale-split";
import { loadFinancialEvaluationRowsForItems } from "@/lib/lucratividade/evaluation/financial-evaluation-data";
import { marginExclusionReason } from "@/lib/lucratividade/margin-summary";
import { buildRowIssues, type RowIssue } from "@/lib/lucratividade/row-issues";
import { fetchItemsByIdsBatched, fetchOrdersInDateRange } from "@/lib/mercadolibre/api";
import { isFulfillmentListing } from "@/lib/mercadolibre/fulfillment/fulfillment-stock";
import { mlAvailableStockUnits } from "@/lib/mercadolibre/fulfillment/ml-available-stock";
import type { ItemBody, OrderSearchOrder } from "@/lib/mercadolibre/types";
import { loadListingGroups, type ListingOption } from "@/lib/products/listing-groups/listing-groups";
import { ensureCompanySettings } from "@/lib/products/product-data";
import { automaticWarehouseQtyByListing } from "@/lib/stock/stock-bridge";

/**
 * Dados da página do anúncio, um carregador por bloco: a página começa todos
 * juntos e cada bloco aparece quando o seu termina.
 */

/** Período do quadro de vendas, o mesmo da Curva A. */
export const ITEM_SALES_PERIOD_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export type ItemSeller = { accessToken: string; userId: number };

/**
 * O produto físico do anúncio. Estoque e venda são dele (todas as opções de
 * venda ativas ou pausadas); preço, margem e catálogo são só deste anúncio.
 */
export type ItemProduct = {
  item: ItemBody;
  members: ItemBody[];
  memberIds: string[];
  principalId: string;
  /** Só quando há mais de uma opção de venda. */
  options: ListingOption[] | null;
};

export async function loadItemProduct(
  organizationId: string,
  seller: ItemSeller,
  item: ItemBody,
): Promise<ItemProduct> {
  const groups = await loadListingGroups(organizationId, { extraItems: [item] });
  const options = groups.optionsOf(item.id);
  const hasVariations = (candidate: ItemBody) => (candidate.variations?.length ?? 0) > 0;

  const otherIds = hasVariations(item)
    ? []
    : options
        .filter(
          (option) =>
            option.mlItemId !== item.id &&
            (option.mlStatus === "active" || option.mlStatus === "paused"),
        )
        .map((option) => option.mlItemId);
  const others =
    otherIds.length > 0
      ? (await fetchItemsByIdsBatched(seller.accessToken, otherIds)).filter(
          (other) => !hasVariations(other),
        )
      : [];
  const members = [item, ...others];

  return {
    item,
    members,
    memberIds: members.map((member) => member.id),
    principalId: groups.principalOf(item.id),
    options: options.length > 1 ? options : null,
  };
}

export type ItemSalesData = {
  sales: ListingSales;
  /** Janela de Planejamento (dias) e as unidades vendidas nela: o ritmo do estoque. */
  windowDays: number;
  unitsInWindow: number;
};

/** Uma leitura só dos pedidos do produto serve ao quadro de vendas e ao planejamento. */
export async function loadItemSales(
  organizationId: string,
  seller: ItemSeller,
  product: ItemProduct,
  now: Date = new Date(),
): Promise<ItemSalesData> {
  const { salesAverageWindowDays: windowDays } = await loadOperationalSettings(organizationId);
  const periods = resolveClosedPeriods(ITEM_SALES_PERIOD_DAYS, now);
  const windowStart = new Date(now.getTime() - windowDays * DAY_MS);
  const from = windowStart < periods.from ? windowStart : periods.from;

  const orders: OrderSearchOrder[] = (
    await Promise.all(
      product.memberIds.map((itemId) =>
        fetchOrdersInDateRange(seller.accessToken, seller.userId, from, now, {
          dateField: "date_closed",
          itemId,
          concurrency: 4,
        }),
      ),
    )
  ).flat();

  return {
    sales: buildListingSales(orders, product.memberIds, periods),
    windowDays,
    unitsInWindow: unitsSoldSince(orders, product.memberIds, windowStart),
  };
}

export type ItemStockData = {
  mlStock: number;
  warehouseStock: number;
  totalStock: number;
  /** Prazo de compra até o galpão, cadastrado no produto (0 = sem prazo). */
  purchaseLeadDays: number;
  windowDays: number;
  unitsInWindow: number;
  plan: StockPlanningDisplay;
  warehouseNotes: string | null;
  openCycle: { kind: OperationCycleKind; columnLabel: string } | null;
};

export async function loadItemStock(
  organizationId: string,
  product: ItemProduct,
  salesPromise: Promise<ItemSalesData>,
): Promise<ItemStockData> {
  const { item, members, memberIds } = product;
  const [{ windowDays, unitsInWindow }, settings, warehouseRows, autoWarehouse, openCycle] =
    await Promise.all([
      salesPromise,
      loadOperationalSettings(organizationId),
      prisma.warehouseStock.findMany({
        where: { mlItemId: { in: memberIds }, organizationId },
        select: { mlItemId: true, quantity: true, purchaseLeadTimeDays: true, notes: true },
      }),
      // Estoque automático: galpão do livro, sem somar o depósito duas vezes.
      automaticWarehouseQtyByListing(organizationId, [
        { mlItemId: item.id, isFulfillment: members.every(isFulfillmentListing) },
      ]),
      loadOpenCycle(organizationId, [...new Set([...memberIds, product.principalId])]),
    ]);

  const own = warehouseRows.find((row) => row.mlItemId === item.id) ?? null;
  const purchaseLeadDays =
    own?.purchaseLeadTimeDays ??
    warehouseRows.find((row) => row.purchaseLeadTimeDays != null)?.purchaseLeadTimeDays ??
    0;
  const mlStock = members.length > 1 ? pooledMlStock(members) : mlAvailableStockUnits(item);
  // Sem estoque automático: o galpão digitado, somado entre as opções.
  const warehouseStock = autoWarehouse
    ? (autoWarehouse.get(item.id) ?? 0)
    : warehouseRows.reduce((sum, row) => sum + row.quantity, 0);
  const totalStock = mlStock + warehouseStock;

  return {
    mlStock,
    warehouseStock,
    totalStock,
    purchaseLeadDays,
    windowDays,
    unitsInWindow,
    plan: computeStockPlanningDisplay(
      totalStock,
      unitsInWindow,
      windowDays,
      toStockPlanningValues(settings),
      purchaseLeadDays,
    ),
    warehouseNotes: own?.notes ?? null,
    openCycle,
  };
}

async function loadOpenCycle(
  organizationId: string,
  mlItemIds: string[],
): Promise<ItemStockData["openCycle"]> {
  const cycle = await prisma.replenishmentCycle.findFirst({
    where: { organizationId, mlItemId: { in: mlItemIds }, status: { not: "completed" } },
    orderBy: { updatedAt: "desc" },
    select: { kind: true, columnId: true },
  });
  if (!cycle) return null;
  const columns = await loadOrMaterializeKanbanColumns(organizationId, cycle.kind);
  const column = columns.find((candidate) => candidate.id === cycle.columnId) ?? columns[0];
  return { kind: cycle.kind, columnLabel: column?.label ?? "Em andamento" };
}

export type ItemMarginData = {
  salePrice: number;
  /** Preço cheio, só quando há promoção ativa. */
  regularPrice: number | null;
  pmaPrice: number | null;
  /** `null` = falta dado para a conta; `issues` diz o quê e como resolver. */
  split: SaleSplit | null;
  issues: RowIssue[];
};

/** Preço de hoje e a conta de uma venda, como na Lucratividade. `null` em anúncio encerrado. */
export async function loadItemMargin(
  organizationId: string,
  seller: ItemSeller,
  item: ItemBody,
): Promise<ItemMarginData | null> {
  const [rows, company] = await Promise.all([
    loadFinancialEvaluationRowsForItems(
      seller.accessToken,
      seller.userId,
      organizationId,
      [item],
    ),
    ensureCompanySettings(organizationId),
  ]);
  const row = rows[0];
  if (!row) return null;

  return {
    salePrice: row.salePrice,
    regularPrice:
      row.hasPromotion && row.regularPrice !== null && row.regularPrice > row.salePrice
        ? row.regularPrice
        : null,
    pmaPrice: row.pmaPrice,
    split: marginExclusionReason(row) === null ? buildSaleSplit(row) : null,
    issues: buildRowIssues(row, {
      taxRegime: company.taxRegime,
      simplesRateConfigured: company.simplesAliquotaEfetivaPercent != null,
    }),
  };
}

export type ItemCatalogData = {
  status: string | null;
  sellerPrice: number | null;
  priceToWin: number | null;
  polledAt: string | null;
};

/** Último retrato da disputa de catálogo, gravado pelo cron. */
export async function loadItemCatalog(
  organizationId: string,
  itemId: string,
): Promise<ItemCatalogData | null> {
  const row = await prisma.listing.findFirst({
    where: { mlItemId: itemId, organizationId },
    select: {
      catalogStatus: true,
      catalogSellerPrice: true,
      catalogPriceToWin: true,
      catalogPolledAt: true,
    },
  });
  if (!row) return null;
  return {
    status: row.catalogStatus,
    sellerPrice: row.catalogSellerPrice === null ? null : Number(row.catalogSellerPrice),
    priceToWin: row.catalogPriceToWin === null ? null : Number(row.catalogPriceToWin),
    polledAt: row.catalogPolledAt?.toISOString() ?? null,
  };
}
