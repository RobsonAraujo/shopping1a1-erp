import { curvaAConfig } from "@/config/curva-a";
import type { CurvaAPayload } from "@/lib/insights/curva-a/curva-a-payload";
import type { CurvaAListingSales, CurvaAWindow } from "@/lib/insights/curva-a/curva-a-sales";
import { groupRowsByProduct } from "@/lib/products/group-rows-by-product";

type ProductSales = CurvaAListingSales & { lookupIds: string[] };

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** O anúncio que representa o produto: o que mais vendeu (nos dois períodos, no empate). */
function bestSeller(group: CurvaAListingSales[]): CurvaAListingSales {
  return group.reduce((best, row) =>
    row.revenue > best.revenue ||
    (row.revenue === best.revenue && row.previousRevenue > best.previousRevenue)
      ? row
      : best,
  );
}

function mergeProduct(
  group: CurvaAListingSales[],
  principalOf: (mlItemId: string) => string,
): ProductSales {
  const lead = bestSeller(group);
  return {
    ...lead,
    lookupIds: [...new Set(group.flatMap((row) => [row.mlItemId, principalOf(row.mlItemId)]))],
    revenue: sum(group.map((row) => row.revenue)),
    units: sum(group.map((row) => row.units)),
    previousRevenue: sum(group.map((row) => row.previousRevenue)),
    trend: lead.trend.map((_, index) => sum(group.map((row) => row.trend[index] ?? 0))),
  };
}

/**
 * Curva A: do maior para o menor, até completar a % do faturamento. O produto
 * que cruza a linha entra, então a curva sempre cobre pelo menos essa %.
 */
export function cutCurveA<T extends { mlItemId: string }>(
  products: readonly T[],
  revenueOf: (product: T) => number,
): T[] {
  const ranked = products
    .filter((product) => revenueOf(product) > 0)
    .sort((a, b) => revenueOf(b) - revenueOf(a) || a.mlItemId.localeCompare(b.mlItemId));
  const target = (sum(ranked.map(revenueOf)) * curvaAConfig.revenueSharePercent) / 100;

  const curve: T[] = [];
  let covered = 0;
  for (const product of ranked) {
    // Meio centavo de folga: soma de decimais não pode puxar um produto a mais.
    if (covered >= target - 0.005) break;
    covered += revenueOf(product);
    curve.push(product);
  }
  return curve;
}

/** Monta o resultado gravado; as fotos entram depois, só dos produtos que aparecem. */
export function buildCurvaAPayload(
  listings: readonly CurvaAListingSales[],
  window: Pick<CurvaAWindow, "periodStart" | "periodEnd">,
  principalOf: (mlItemId: string) => string,
): CurvaAPayload {
  const products = groupRowsByProduct(listings, bestSeller, principalOf).map((group) =>
    mergeProduct(group, principalOf),
  );
  const curve = cutCurveA(products, (product) => product.revenue);
  const previousCurve = cutCurveA(products, (product) => product.previousRevenue);
  const inCurve = new Set(curve.map((product) => product.mlItemId));
  const wasInCurve = new Set(previousCurve.map((product) => product.mlItemId));
  const totalRevenue = sum(products.map((product) => product.revenue));
  const hasPrevious = previousCurve.length > 0;

  return {
    periodStart: window.periodStart,
    periodEnd: window.periodEnd,
    totalRevenue: round2(totalRevenue),
    curveRevenue: round2(sum(curve.map((product) => product.revenue))),
    sellingCount: products.filter((product) => product.revenue > 0).length,
    curveCount: curve.length,
    hasPrevious,
    products: curve.slice(0, curvaAConfig.maxProducts).map((product) => ({
      mlItemId: product.mlItemId,
      title: product.title,
      sku: product.sku,
      imageUrl: null,
      lookupIds: product.lookupIds,
      revenue: round2(product.revenue),
      units: product.units,
      sharePercent: round2((product.revenue / totalRevenue) * 100),
      previousRevenue: round2(product.previousRevenue),
      enteredCurve: hasPrevious && !wasInCurve.has(product.mlItemId),
      trend: product.trend.map(Math.round),
    })),
    leftCurve: previousCurve
      .filter((product) => !inCurve.has(product.mlItemId))
      .slice(0, curvaAConfig.maxLeft)
      .map((product) => ({
        mlItemId: product.mlItemId,
        title: product.title,
        sku: product.sku,
        imageUrl: null,
        revenue: round2(product.revenue),
        previousRevenue: round2(product.previousRevenue),
      })),
  };
}

/** Variação (%) contra o período anterior; `null` quando não havia venda para comparar. */
export function revenueChangePercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
