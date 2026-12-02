import { skuKeyFromListing } from "@/lib/inventory/inventory-stock-report";

type ProductRow = { mlItemId: string; sku: string | null };

function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return [...groups.values()];
}

/**
 * Junta as linhas de anúncio do mesmo produto, na ordem em que aparecem:
 * primeiro pelo produto físico (o anúncio principal das opções de venda, mesmo
 * com SKU diferente no texto), depois pelo SKU do anúncio que representa cada
 * grupo (ex.: o par próprio + catálogo). Sem SKU, a linha não se junta a outra.
 */
export function groupRowsByProduct<T extends ProductRow>(
  rows: readonly T[],
  /** O anúncio que representa o grupo (o SKU dele decide a segunda junção). */
  pickLead: (group: T[]) => T,
  principalOf?: (mlItemId: string) => string,
): T[][] {
  const byProduct = principalOf
    ? groupBy(rows, (row) => principalOf(row.mlItemId))
    : rows.map((row) => [row]);
  const bySku = groupBy(byProduct, (group) => {
    const lead = pickLead(group);
    return skuKeyFromListing(lead.sku, lead.mlItemId);
  });
  return bySku.map((groups) => groups.flat());
}
