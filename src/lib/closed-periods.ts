import { atReportTime, zonedYmd } from "@/lib/report-timezone";

/**
 * Dois períodos seguidos e do mesmo tamanho, em dias fechados no fuso do
 * relatório: o atual termina **ontem** e o anterior vem logo antes. O dia de
 * hoje fica de fora, porque um dia pela metade faria toda comparação parecer
 * uma queda.
 */
export type ClosedPeriods = {
  /** Instantes que cobrem os dois períodos. */
  from: Date;
  to: Date;
  /** Primeiro dia do período anterior (`YYYY-MM-DD`). */
  previousStart: string;
  periodStart: string;
  periodEnd: string;
};

export function resolveClosedPeriods(periodDays: number, now: Date = new Date()): ClosedPeriods {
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

/** Variação (%) contra o período anterior; `null` quando não havia venda para comparar. */
export function revenueChangePercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
