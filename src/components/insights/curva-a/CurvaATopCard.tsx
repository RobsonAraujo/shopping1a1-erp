import { Sparkline } from "@/components/shared/metrics/Sparkline";
import { Card } from "@/components/ui/card";
import { curvaAConfig } from "@/config/curva-a";
import { RevenueChange } from "@/components/shared/metrics/RevenueChange";
import { formatMoneyWhole } from "@/lib/format-money";
import { formatPercent } from "@/lib/format-percent";
import type { CurvaAProductView } from "@/lib/insights/curva-a/curva-a-data";
import {
  ProductNotice,
  ProductPhoto,
  ProductTitleLink,
  reserveText,
  stockText,
  unitsText,
} from "@/components/insights/curva-a/product-parts";

/** Um dos três produtos que mais faturam. */
export function CurvaATopCard({
  product,
  position,
}: {
  product: CurvaAProductView;
  position: number;
}) {
  return (
    <Card className="flex h-full flex-col overflow-hidden rounded-2xl">
      <div className="relative">
        <ProductPhoto imageUrl={product.imageUrl} variant="highlight" />
        <span className="absolute left-4 top-4 rounded-full bg-[var(--primary)] px-3 py-1 text-sm font-bold text-[var(--primary-foreground)]">
          {position}º
        </span>
      </div>

      <div className="flex flex-1 flex-col border-t border-[var(--border)] p-5">
        <p className="flex items-baseline gap-2">
          <span className="text-4xl font-bold tabular-nums tracking-tight text-[var(--foreground)]">
            {formatPercent(product.sharePercent)}
          </span>
          <span className="text-sm text-[var(--muted-foreground)]">do faturamento</span>
        </p>
        <ProductTitleLink product={product} className="mt-2 line-clamp-2 text-sm leading-snug" />
        {product.sku ? (
          <p className="mt-0.5 truncate text-xs text-[var(--muted-foreground)]">{product.sku}</p>
        ) : null}

        <div className="mt-4 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-lg font-semibold tabular-nums text-[var(--foreground)]">
              {formatMoneyWhole(product.revenue)}
              <RevenueChange
                revenue={product.revenue}
                previousRevenue={product.previousRevenue}
                periodDays={curvaAConfig.periodDays}
              />
            </p>
            <p className="text-xs text-[var(--muted-foreground)]">{unitsText(product.units)}</p>
          </div>
          <Sparkline
            values={product.trend}
            className="h-10 w-24 shrink-0"
            ariaLabel={`Vendas dos últimos ${curvaAConfig.periodDays * 2} dias`}
          />
        </div>

        <dl className="mt-auto grid grid-cols-2 gap-4 pt-5">
          <div>
            <dt className="text-xs text-[var(--muted-foreground)]">Estoque dura</dt>
            <dd className="font-semibold tabular-nums text-[var(--foreground)]">
              {stockText(product)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--muted-foreground)]">Guardar</dt>
            <dd className="font-semibold tabular-nums text-[var(--foreground)]">
              {reserveText(product)}
            </dd>
          </div>
        </dl>
        {product.notice ? (
          <div className="mt-4">
            <ProductNotice notice={product.notice} />
          </div>
        ) : null}
      </div>
    </Card>
  );
}
