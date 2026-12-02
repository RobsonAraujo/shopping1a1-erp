import { RevenueChange } from "@/components/shared/metrics/RevenueChange";
import { curvaAConfig } from "@/config/curva-a";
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

/** Colunas da lista no computador (o cabeçalho usa as mesmas). */
export const ROW_GRID_CLASS =
  "lg:grid lg:grid-cols-[2.5rem_minmax(0,1fr)_11rem_9rem_6rem_6rem] lg:items-center lg:gap-5";

/** Um produto da curva A, do 4º em diante. */
export function CurvaARow({
  product,
  position,
  topSharePercent,
}: {
  product: CurvaAProductView;
  position: number;
  /** Fatia do 1º lugar: a barra cheia. */
  topSharePercent: number;
}) {
  return (
    <li className={`relative px-4 py-4 sm:px-6 ${ROW_GRID_CLASS}`}>
      <span className="hidden text-sm font-semibold tabular-nums text-[var(--muted-foreground)] lg:block">
        {position}º
      </span>

      <div className="flex min-w-0 items-center gap-3">
        <ProductPhoto imageUrl={product.imageUrl} variant="list" />
        <div className="min-w-0">
          <p className="flex min-w-0 gap-1.5 text-sm">
            <span className="shrink-0 font-semibold text-[var(--muted-foreground)] lg:hidden">
              {position}º
            </span>
            <ProductTitleLink product={product} className="truncate" />
          </p>
          <p className="truncate text-xs text-[var(--muted-foreground)]">
            {product.sku ? `${product.sku} · ` : ""}
            {unitsText(product.units)}
          </p>
          {product.notice ? (
            <div className="mt-1.5">
              <ProductNotice notice={product.notice} />
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3 lg:mt-0">
        <span className="h-2 flex-1" aria-hidden>
          <span
            className="block h-full rounded-r-full bg-[var(--primary)]"
            style={{ width: `${Math.max(2, (product.sharePercent / topSharePercent) * 100)}%` }}
          />
        </span>
        <span className="w-12 text-right text-sm font-semibold tabular-nums text-[var(--foreground)]">
          {formatPercent(product.sharePercent)}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-3 text-sm lg:contents">
        <Figure label="Faturou">
          <span className="flex flex-wrap items-center gap-x-1.5 lg:justify-end">
            {formatMoneyWhole(product.revenue)}
            <RevenueChange
              revenue={product.revenue}
              previousRevenue={product.previousRevenue}
              periodDays={curvaAConfig.periodDays}
            />
          </span>
        </Figure>
        <Figure label="Estoque dura">{stockText(product)}</Figure>
        <Figure label="Guardar">{reserveText(product)}</Figure>
      </dl>
    </li>
  );
}

function Figure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="lg:text-right">
      <dt className="text-xs text-[var(--muted-foreground)] lg:sr-only">{label}</dt>
      <dd className="font-medium tabular-nums text-[var(--foreground)]">{children}</dd>
    </div>
  );
}
