import { DailySalesChart } from "@/components/items/DailySalesChart";
import { RevenueChange } from "@/components/shared/metrics/RevenueChange";
import { formatMoneyWhole } from "@/lib/format-money";
import type { ListingSales } from "@/lib/items/listing-sales";
import { formatYmdRangeShort } from "@/lib/lucratividade/period-presets";

/** Quanto o produto vendeu nos últimos dias fechados, com o gráfico por dia. */
export function ItemSalesPanel({
  sales,
  optionCount,
  soldTotal,
}: {
  sales: ListingSales;
  /** Opções de venda somadas (1 = só este anúncio). */
  optionCount: number;
  /** Vendidos desde a criação do anúncio, segundo o ML. */
  soldTotal: number;
}) {
  const periodDays = sales.days.length;
  const perDay = sales.units / periodDays;

  return (
    <section
      aria-labelledby="item-sales"
      className="grid gap-8 rounded-3xl bg-[var(--primary)] p-6 text-[var(--primary-foreground)] sm:p-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-12 lg:p-10"
    >
      <div className="flex flex-col">
        <h2 id="item-sales" className="text-sm text-[var(--primary-foreground)]/70">
          Vendas dos últimos {periodDays} dias ·{" "}
          {formatYmdRangeShort(sales.periodStart, sales.periodEnd)}
        </h2>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-3">
          <span className="text-4xl font-bold tabular-nums tracking-tight sm:text-5xl">
            {formatMoneyWhole(sales.revenue)}
          </span>
          <RevenueChange
            revenue={sales.revenue}
            previousRevenue={sales.previousRevenue}
            periodDays={periodDays}
            onPrimary
          />
        </p>
        {optionCount > 1 ? (
          <p className="mt-1 text-xs text-[var(--primary-foreground)]/70">
            Soma as {optionCount} opções de venda do produto
          </p>
        ) : null}

        <dl className="mt-auto grid grid-cols-3 gap-4 pt-8">
          <Figure label="Unidades" value={sales.units.toLocaleString("pt-BR")} />
          <Figure
            label="Por dia"
            value={perDay.toLocaleString("pt-BR", { maximumFractionDigits: perDay < 10 ? 1 : 0 })}
          />
          <Figure label="Desde o início" value={soldTotal.toLocaleString("pt-BR")} />
        </dl>
      </div>

      {sales.revenue > 0 ? (
        <DailySalesChart days={sales.days} />
      ) : (
        <p className="flex min-h-40 items-center justify-center rounded-2xl bg-[var(--primary-foreground)]/10 p-6 text-center text-sm">
          Nenhuma venda nos últimos {periodDays} dias.
        </p>
      )}
    </section>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col justify-end">
      <dt className="text-xs text-[var(--primary-foreground)]/70">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
