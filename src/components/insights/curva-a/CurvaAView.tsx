import { CurvaAHero } from "@/components/insights/curva-a/CurvaAHero";
import { CurvaALeftList } from "@/components/insights/curva-a/CurvaALeftList";
import { CurvaARow, ROW_GRID_CLASS } from "@/components/insights/curva-a/CurvaARow";
import { CurvaATopCard } from "@/components/insights/curva-a/CurvaATopCard";
import { Card } from "@/components/ui/card";
import { curvaAConfig } from "@/config/curva-a";
import type { CurvaAView as CurvaAViewData } from "@/lib/insights/curva-a/curva-a-data";

const TOP_COUNT = 3;

export function CurvaAView({ view }: { view: CurvaAViewData }) {
  if (view.products.length === 0) {
    return (
      <>
        <Card className="rounded-2xl p-8 text-center">
          <h2 className="text-lg font-semibold text-[var(--foreground)]">
            Nenhuma venda nos últimos {curvaAConfig.periodDays} dias
          </h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Assim que as vendas entrarem, seus produtos principais aparecem aqui.
          </p>
        </Card>
        <CurvaALeftList products={view.leftCurve} />
      </>
    );
  }

  const top = view.products.slice(0, TOP_COUNT);
  const rest = view.products.slice(TOP_COUNT);
  const hiddenCount = view.curveCount - view.products.length;

  return (
    <>
      <CurvaAHero view={view} />

      <section aria-label="Produtos da curva A" className="space-y-6">
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {top.map((product, index) => (
            <li key={product.mlItemId}>
              <CurvaATopCard product={product} position={index + 1} />
            </li>
          ))}
        </ol>

        {rest.length > 0 ? (
          <Card className="overflow-hidden rounded-2xl">
            <div
              aria-hidden
              className={`hidden border-b border-[var(--border)] px-6 py-3 text-xs text-[var(--muted-foreground)] ${ROW_GRID_CLASS}`}
            >
              <span />
              <span>Produto</span>
              <span>Fatia do faturamento</span>
              <span className="text-right">Faturou</span>
              <span className="text-right">Estoque dura</span>
              <span className="text-right">Guardar</span>
            </div>
            <ol start={TOP_COUNT + 1} className="divide-y divide-[var(--border)]">
              {rest.map((product, index) => (
                <CurvaARow
                  key={product.mlItemId}
                  product={product}
                  position={TOP_COUNT + index + 1}
                  topSharePercent={view.products[0]!.sharePercent}
                />
              ))}
            </ol>
          </Card>
        ) : null}
        {hiddenCount > 0 ? (
          <p className="text-center text-sm text-[var(--muted-foreground)]">
            Mostrando os {view.products.length} maiores. A curva A tem mais {hiddenCount}.
          </p>
        ) : null}
      </section>

      <CurvaALeftList products={view.leftCurve} />
    </>
  );
}
