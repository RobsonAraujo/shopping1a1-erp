import type { ClosedPeriods } from "@/lib/closed-periods";
import {
  listingIdFromOrderLine,
  quantityFromOrderLine,
  revenueFromOrderLine,
} from "@/lib/lucratividade/sales/period-sales-aggregate";
import type { OrderSearchOrder } from "@/lib/mercadolibre/types";
import { zonedYmd } from "@/lib/report-timezone";

const DAY_MS = 24 * 60 * 60 * 1000;

export type ListingSalesDay = { ymd: string; revenue: number; units: number };

export type ListingSales = {
  periodStart: string;
  periodEnd: string;
  revenue: number;
  units: number;
  previousRevenue: number;
  /** Um item por dia do período atual, inclusive os dias sem venda. */
  days: ListingSalesDay[];
};

function daysBetween(startYmd: string, endYmd: string): ListingSalesDay[] {
  const days: ListingSalesDay[] = [];
  for (let at = Date.parse(startYmd); at <= Date.parse(endYmd); at += DAY_MS) {
    days.push({ ymd: new Date(at).toISOString().slice(0, 10), revenue: 0, units: 0 });
  }
  return days;
}

/** Linhas dos anúncios pedidos; um pedido lido duas vezes conta uma. */
function* linesOf(
  orders: readonly OrderSearchOrder[],
  listingIds: ReadonlySet<string>,
): Generator<{ order: OrderSearchOrder; closedAt: Date; units: number; revenue: number }> {
  const seen = new Set<string>();
  for (const order of orders) {
    const id = order.id == null ? null : String(order.id);
    if (id !== null) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    const closedAt = new Date(order.date_closed ?? "");
    if (order.status === "cancelled" || Number.isNaN(closedAt.getTime())) continue;
    for (const line of order.order_items ?? []) {
      const listingId = listingIdFromOrderLine(line);
      const units = quantityFromOrderLine(line);
      if (!listingId || !listingIds.has(listingId) || units <= 0) continue;
      yield { order, closedAt, units, revenue: revenueFromOrderLine(line) };
    }
  }
}

/** Vendas pagas do produto por dia: o mesmo critério e o mesmo período da Curva A. */
export function buildListingSales(
  orders: readonly OrderSearchOrder[],
  listingIds: readonly string[],
  periods: ClosedPeriods,
): ListingSales {
  const days = daysBetween(periods.periodStart, periods.periodEnd);
  const dayByYmd = new Map(days.map((day) => [day.ymd, day]));
  let previousRevenue = 0;

  for (const { order, closedAt, units, revenue } of linesOf(orders, new Set(listingIds))) {
    if (order.status !== "paid") continue;
    const ymd = zonedYmd(closedAt);
    const day = dayByYmd.get(ymd);
    if (day) {
      day.units += units;
      day.revenue += revenue;
    } else if (ymd >= periods.previousStart && ymd < periods.periodStart) {
      previousRevenue += revenue;
    }
  }

  return {
    periodStart: periods.periodStart,
    periodEnd: periods.periodEnd,
    revenue: days.reduce((sum, day) => sum + day.revenue, 0),
    units: days.reduce((sum, day) => sum + day.units, 0),
    previousRevenue,
    days,
  };
}

/** Unidades vendidas desde `since` (todo pedido não cancelado): o ritmo do planejamento de estoque. */
export function unitsSoldSince(
  orders: readonly OrderSearchOrder[],
  listingIds: readonly string[],
  since: Date,
): number {
  let units = 0;
  for (const line of linesOf(orders, new Set(listingIds))) {
    if (line.closedAt.getTime() >= since.getTime()) units += line.units;
  }
  return units;
}
