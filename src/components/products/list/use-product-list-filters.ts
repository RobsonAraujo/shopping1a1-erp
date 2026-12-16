"use client";

import { useCallback, useMemo, useState } from "react";
import type { FilterChip } from "@/components/ui/filter-chips";
import {
  ALL_SUPPLIERS,
  DEFAULT_PRODUCT_LIST_FILTERS,
  DEFAULT_PRODUCT_SITUATION,
  PRODUCT_SITUATION_LABEL,
  countBySituation,
  emptyProductListMessage,
  filterProducts,
  hasActiveFilters,
  isPendingSituation,
  supplierFilterOptions,
  visibleSituations,
  type ProductFiscalFilter,
  type ProductListFilters,
  type ProductListItem,
  type ProductSituation,
} from "@/lib/products/product-list-filters";
import { PRODUCT_SITUATION_PARAM } from "@/lib/products/product-list-url";

/** Troca a situação na URL sem refazer o servidor (o Next sincroniza o
 *  `replaceState` nativo com o roteador dele). */
function writeSituationToUrl(situation: ProductSituation) {
  const params = new URLSearchParams(window.location.search);
  if (situation === DEFAULT_PRODUCT_SITUATION) {
    params.delete(PRODUCT_SITUATION_PARAM);
  } else {
    params.set(PRODUCT_SITUATION_PARAM, situation);
  }
  const query = params.toString();
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${query ? `?${query}` : ""}`,
  );
}

export function useProductListFilters<T extends ProductListItem>({
  products,
  initialSituation,
  showTaxGap,
  incentiveNcms,
}: {
  products: readonly T[];
  initialSituation: ProductSituation;
  /** `false` no Simples: o imposto é a alíquota da empresa, nunca falta por produto. */
  showTaxGap: boolean;
  incentiveNcms: ReadonlySet<string>;
}) {
  const [state, setState] = useState<ProductListFilters>({
    ...DEFAULT_PRODUCT_LIST_FILTERS,
    situation: initialSituation,
  });

  // "Sem imposto" não existe no Simples: um link antigo cai em "Ativos".
  const filters = useMemo<ProductListFilters>(
    () =>
      !showTaxGap && state.situation === "sem-imposto"
        ? { ...state, situation: DEFAULT_PRODUCT_SITUATION }
        : state,
    [state, showTaxGap],
  );
  const context = useMemo(() => ({ incentiveNcms }), [incentiveNcms]);

  const filtered = useMemo(
    () => filterProducts(products, filters, context),
    [products, filters, context],
  );

  const chips = useMemo<FilterChip<ProductSituation>[]>(() => {
    const counts = countBySituation(products, filters, context);
    return visibleSituations(counts, {
      selected: filters.situation,
      showTaxGap,
    }).map((situation) => ({
      id: situation,
      label: PRODUCT_SITUATION_LABEL[situation],
      count: counts[situation],
      tone: isPendingSituation(situation)
        ? "warning"
        : situation === "inativos"
          ? "neutral"
          : "primary",
    }));
  }, [products, filters, context, showTaxGap]);

  const supplierOptions = useMemo(
    () => supplierFilterOptions(products, filters, context),
    [products, filters, context],
  );

  const supplierName = useMemo(
    () =>
      filters.supplierId === ALL_SUPPLIERS
        ? null
        : (products.find((p) => p.supplierId === filters.supplierId)
            ?.supplierName ?? null),
    [products, filters.supplierId],
  );

  const setSituation = useCallback((situation: ProductSituation) => {
    setState((prev) => ({ ...prev, situation }));
    writeSituationToUrl(situation);
  }, []);

  const setSupplierId = useCallback((supplierId: string) => {
    setState((prev) => ({ ...prev, supplierId }));
  }, []);

  const setFiscal = useCallback((fiscal: ProductFiscalFilter) => {
    setState((prev) => ({ ...prev, fiscal }));
  }, []);

  const setQuery = useCallback((query: string) => {
    setState((prev) => ({ ...prev, query }));
  }, []);

  const clear = useCallback(() => {
    setState(DEFAULT_PRODUCT_LIST_FILTERS);
    writeSituationToUrl(DEFAULT_PRODUCT_SITUATION);
  }, []);

  return {
    filters,
    filtered,
    chips,
    supplierOptions,
    totalCount: products.length,
    isFiltering: hasActiveFilters(filters),
    emptyMessage: emptyProductListMessage(filters, {
      totalProducts: products.length,
      supplierName,
    }),
    setSituation,
    setSupplierId,
    setFiscal,
    setQuery,
    clear,
  };
}

export type ProductListFiltersState = ReturnType<
  typeof useProductListFilters
>;
