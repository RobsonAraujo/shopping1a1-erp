import { curvaAConfig } from "@/config/curva-a";
import {
  listingIdFromOrderLine,
  quantityFromOrderLine,
  revenueFromOrderLine,
} from "@/lib/lucratividade/period-sales-aggregate";
import type { OrderSearchOrder } from "@/lib/mercadolibre/types";
import { atReportTime, zonedYmd } from "@/lib/report-timezone";
import { skuFromOrderLine } from "@/lib/tax-report/ml/sku-from-order-line";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Os dois períodos da conta: o atual termina **ontem** e o anterior vem logo
 * antes, do mesmo tamanho. O dia de hoje fica de fora, então o resultado não
 * muda ao longo do dia e uma leitura diária basta.
 */
export type CurvaAWindow = {
  /** Intervalo dos pedidos a ler (os dois períodos). */
  from: Date;
  to: Date;
  /** Primeiro dia do período anterior. */
  previousStart: string;
  periodStart: string;
  periodEnd: string;
};

export function resolveCurvaAWindow(now: Date = new Date()): CurvaAWindow {
  const { periodDays } = curvaAConfig;
  const from = atReportTime(now, periodDays * 2, 0, 0);
  const to = new Date(atReportTime(now, 0, 0, 0).getTime() - 1);
  return {
    from,
    to,
    previousStart: zonedYmd(from),
    periodStart: zonedYmd(atReportTime(now, periodDays, 0, 0)),
    periodEnd: zonedYmd(to),
  };
}

/** Vendas de um anúncio nos dois períodos. */
export type CurvaAListingSales = {
  mlItemId: string;
  title: string;
  sku: string | null;
  revenue: number;
  units: number;
  previousRevenue: number;
  trend: number[];
};

function dayIndex(order: OrderSearchOrder, window: CurvaAWindow): number | null {
  const closedAt = new Date(order.date_closed ?? "");
  if (Number.isNaN(closedAt.getTime())) return null;
  const index = Math.round(
    (Date.parse(zonedYmd(closedAt)) - Date.parse(window.previousStart)) / DAY_MS,
  );
  return index >= 0 && index < curvaAConfig.periodDays * 2 ? index : null;
}

/** Soma os pedidos lote a lote, guardando só os totais por anúncio. */
export function createCurvaASalesAccumulator(window: CurvaAWindow) {
  const { periodDays, trendBucketDays } = curvaAConfig;
  const byListing = new Map<string, CurvaAListingSales>();

  return {
    add(orders: readonly OrderSearchOrder[]): void {
      for (const order of orders) {
        if (order.status === "cancelled") continue;
        const day = dayIndex(order, window);
        if (day === null) continue;

        for (const line of order.order_items ?? []) {
          const mlItemId = listingIdFromOrderLine(line);
          const units = quantityFromOrderLine(line);
          if (!mlItemId || units <= 0) continue;

          const revenue = revenueFromOrderLine(line);
          const sales = byListing.get(mlItemId) ?? {
            mlItemId,
            title: line.item?.title ?? mlItemId,
            sku: skuFromOrderLine(line),
            revenue: 0,
            units: 0,
            previousRevenue: 0,
            trend: new Array<number>(Math.ceil((periodDays * 2) / trendBucketDays)).fill(0),
          };
          if (day >= periodDays) {
            sales.revenue += revenue;
            sales.units += units;
          } else {
            sales.previousRevenue += revenue;
          }
          sales.trend[Math.floor(day / trendBucketDays)]! += revenue;
          byListing.set(mlItemId, sales);
        }
      }
    },
    listings: (): CurvaAListingSales[] => [...byListing.values()],
  };
}
