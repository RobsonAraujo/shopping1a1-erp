import { Card } from "@/components/ui/card";
import { curvaAConfig } from "@/config/curva-a";
import { RevenueChange } from "@/components/shared/metrics/RevenueChange";
import { formatMoneyWhole } from "@/lib/format-money";
import type { CurvaALeftProduct } from "@/lib/insights/curva-a/curva-a-payload";
import { ProductPhoto, ProductTitleLink } from "@/components/insights/curva-a/product-parts";

/** Estavam na curva A no período anterior e saíram. */
export function CurvaALeftList({ products }: { products: CurvaALeftProduct[] }) {
  if (products.length === 0) return null;
  return (
    <section aria-labelledby="curva-a-left">
      <h2 id="curva-a-left" className="text-lg font-semibold text-[var(--foreground)]">
        Saíram da curva A
      </h2>
      <p className="mt-1 text-sm text-[var(--muted-foreground)]">
        Estavam entre os principais nos {curvaAConfig.periodDays} dias anteriores. Vale ver o que
        mudou: preço, estoque ou concorrente.
      </p>
      <Card className="mt-4 rounded-2xl">
        <ul className="divide-y divide-[var(--border)]">
          {products.map((product) => (
            <li key={product.mlItemId} className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <ProductPhoto imageUrl={product.imageUrl} variant="list" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate">
                  <ProductTitleLink product={product} />
                </p>
                <p className="text-xs tabular-nums text-[var(--muted-foreground)]">
                  De {formatMoneyWhole(product.previousRevenue)} para{" "}
                  {formatMoneyWhole(product.revenue)}
                </p>
              </div>
              <RevenueChange
                revenue={product.revenue}
                previousRevenue={product.previousRevenue}
                periodDays={curvaAConfig.periodDays}
              />
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
