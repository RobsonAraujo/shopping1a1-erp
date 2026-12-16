import { matchesItemListSearch } from "@/lib/item-list-search";
import type { ProductView } from "@/lib/products/product-data";
import { normalizeNcm } from "@/lib/tax-incentives/ncm";

/**
 * Filtros da lista de Meus Produtos. Puro: a tela só guarda o estado.
 *
 * As contagens são por faceta: os chips de situação contam com o fornecedor,
 * o fiscal e a busca já aplicados (e vice-versa), para o número do chip ser
 * o que a lista mostra ao clicar nele.
 */

export const PRODUCT_SITUATIONS = [
  "ativos",
  "custo-pendente",
  "sem-ncm",
  "sem-imposto",
  "inativos",
] as const;
export type ProductSituation = (typeof PRODUCT_SITUATIONS)[number];
export const DEFAULT_PRODUCT_SITUATION: ProductSituation = "ativos";

export const PRODUCT_SITUATION_LABEL: Record<ProductSituation, string> = {
  ativos: "Ativos",
  "custo-pendente": "Custo pendente",
  "sem-ncm": "Sem NCM",
  "sem-imposto": "Sem imposto",
  inativos: "Inativos",
};

/** Situações que pedem uma ação do vendedor (chip some quando zera). */
const PENDING_SITUATIONS: ReadonlySet<ProductSituation> = new Set([
  "custo-pendente",
  "sem-ncm",
  "sem-imposto",
]);

export const PRODUCT_FISCAL_FILTERS = [
  "todos",
  "icms-st",
  "monofasico",
  "importado",
  "incentivo",
] as const;
export type ProductFiscalFilter = (typeof PRODUCT_FISCAL_FILTERS)[number];

export const PRODUCT_FISCAL_FILTER_LABEL: Record<ProductFiscalFilter, string> = {
  todos: "Fiscal: todos",
  "icms-st": "ICMS-ST",
  monofasico: "Monofásico",
  importado: "Importado",
  incentivo: "Com incentivo de ICMS",
};

/** Valor do filtro de fornecedor que mostra todos. */
export const ALL_SUPPLIERS = "";

export type ProductListFilters = {
  situation: ProductSituation;
  supplierId: string;
  fiscal: ProductFiscalFilter;
  query: string;
};

export const DEFAULT_PRODUCT_LIST_FILTERS: ProductListFilters = {
  situation: DEFAULT_PRODUCT_SITUATION,
  supplierId: ALL_SUPPLIERS,
  fiscal: "todos",
  query: "",
};

export type ProductListContext = {
  /** NCMs normalizados com incentivo de ICMS cadastrado. */
  incentiveNcms: ReadonlySet<string>;
};

/** Os campos de `ProductView` que os filtros leem. */
export type ProductListItem = Pick<
  ProductView,
  | "mlItemId"
  | "sku"
  | "title"
  | "ncm"
  | "active"
  | "needsCostReview"
  | "taxPercent"
  | "supplierId"
  | "supplierName"
  | "hasIcmsSt"
  | "isMonophasic"
  | "isImported"
  | "icmsIncentiveExcluded"
  | "options"
>;

export function matchesSituation(
  product: ProductListItem,
  situation: ProductSituation,
): boolean {
  switch (situation) {
    case "ativos":
      return product.active;
    case "custo-pendente":
      return product.active && product.needsCostReview;
    case "sem-ncm":
      return product.active && !product.ncm?.trim();
    case "sem-imposto":
      return product.active && product.taxPercent === null;
    case "inativos":
      return !product.active;
  }
}

export function matchesFiscal(
  product: ProductListItem,
  fiscal: ProductFiscalFilter,
  context: ProductListContext,
): boolean {
  switch (fiscal) {
    case "todos":
      return true;
    case "icms-st":
      return product.hasIcmsSt;
    case "monofasico":
      return product.isMonophasic;
    case "importado":
      return product.isImported;
    case "incentivo": {
      const ncm = normalizeNcm(product.ncm);
      return (
        ncm !== null &&
        context.incentiveNcms.has(ncm) &&
        !product.icmsIncentiveExcluded
      );
    }
  }
}

function matchesQuery(product: ProductListItem, query: string): boolean {
  return matchesItemListSearch(query, {
    sku: product.sku,
    title: product.title,
    mlItemId: product.mlItemId,
    // Qualquer MLB das opções de venda acha o produto.
    extra: [
      product.ncm,
      product.supplierName,
      ...(product.options ?? []).map((option) => option.mlItemId),
    ],
  });
}

type Facet = "situation" | "supplier";

function matchesFilters(
  product: ProductListItem,
  filters: ProductListFilters,
  context: ProductListContext,
  skip?: Facet,
): boolean {
  if (skip !== "situation" && !matchesSituation(product, filters.situation)) {
    return false;
  }
  if (
    skip !== "supplier" &&
    filters.supplierId !== ALL_SUPPLIERS &&
    product.supplierId !== filters.supplierId
  ) {
    return false;
  }
  return (
    matchesFiscal(product, filters.fiscal, context) &&
    matchesQuery(product, filters.query)
  );
}

export function filterProducts<T extends ProductListItem>(
  products: readonly T[],
  filters: ProductListFilters,
  context: ProductListContext,
): T[] {
  return products.filter((product) => matchesFilters(product, filters, context));
}

export function countBySituation(
  products: readonly ProductListItem[],
  filters: ProductListFilters,
  context: ProductListContext,
): Record<ProductSituation, number> {
  const counts = Object.fromEntries(
    PRODUCT_SITUATIONS.map((situation) => [situation, 0]),
  ) as Record<ProductSituation, number>;
  for (const product of products) {
    if (!matchesFilters(product, filters, context, "situation")) continue;
    for (const situation of PRODUCT_SITUATIONS) {
      if (matchesSituation(product, situation)) counts[situation] += 1;
    }
  }
  return counts;
}

/**
 * Chips a mostrar: "Ativos" sempre; pendências e inativos só com contagem
 * (um chip zerado de pendência só faria barulho). O chip ligado nunca some,
 * para o vendedor ver qual filtro está valendo.
 */
export function visibleSituations(
  counts: Record<ProductSituation, number>,
  options: { selected: ProductSituation; showTaxGap: boolean },
): ProductSituation[] {
  return PRODUCT_SITUATIONS.filter((situation) => {
    if (situation === "sem-imposto" && !options.showTaxGap) return false;
    if (situation === DEFAULT_PRODUCT_SITUATION) return true;
    if (situation === options.selected) return true;
    return counts[situation] > 0;
  });
}

export function isPendingSituation(situation: ProductSituation): boolean {
  return PENDING_SITUATIONS.has(situation);
}

export type SupplierFilterOption = { value: string; label: string };

/**
 * Fornecedores que aparecem nos produtos, em ordem alfabética, cada um com
 * quantos produtos ele tem nos outros filtros já aplicados.
 */
export function supplierFilterOptions(
  products: readonly ProductListItem[],
  filters: ProductListFilters,
  context: ProductListContext,
): SupplierFilterOption[] {
  const suppliers = new Map<string, { name: string; count: number }>();
  for (const product of products) {
    if (!product.supplierId || !product.supplierName) continue;
    const entry = suppliers.get(product.supplierId) ?? {
      name: product.supplierName,
      count: 0,
    };
    if (matchesFilters(product, filters, context, "supplier")) entry.count += 1;
    suppliers.set(product.supplierId, entry);
  }
  const sorted = [...suppliers.entries()].sort(([, a], [, b]) =>
    a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }),
  );
  return [
    { value: ALL_SUPPLIERS, label: "Todos os fornecedores" },
    ...sorted.map(([id, { name, count }]) => ({
      value: id,
      label: `${name} (${count.toLocaleString("pt-BR")})`,
    })),
  ];
}

export function hasActiveFilters(filters: ProductListFilters): boolean {
  return (
    filters.situation !== DEFAULT_PRODUCT_LIST_FILTERS.situation ||
    filters.supplierId !== ALL_SUPPLIERS ||
    filters.fiscal !== "todos" ||
    filters.query.trim() !== ""
  );
}

const SITUATION_PHRASE: Record<ProductSituation, string> = {
  ativos: " ativo",
  "custo-pendente": " com custo pendente",
  "sem-ncm": " sem NCM",
  "sem-imposto": " sem imposto",
  inativos: " inativo",
};

const FISCAL_PHRASE: Record<ProductFiscalFilter, string> = {
  todos: "",
  "icms-st": " com ICMS-ST",
  monofasico: " monofásico",
  importado: " importado",
  incentivo: " com incentivo de ICMS",
};

/** Por que a lista está vazia, com os filtros que estão valendo. */
export function emptyProductListMessage(
  filters: ProductListFilters,
  options: { totalProducts: number; supplierName: string | null },
): string {
  if (options.totalProducts === 0) {
    return "Nenhum produto cadastrado. Importe os anúncios ou crie um novo.";
  }
  const query = filters.query.trim();
  return [
    "Nenhum produto",
    SITUATION_PHRASE[filters.situation],
    options.supplierName ? ` do fornecedor ${options.supplierName}` : "",
    FISCAL_PHRASE[filters.fiscal],
    query ? ` para "${query}"` : "",
    ".",
  ].join("");
}
