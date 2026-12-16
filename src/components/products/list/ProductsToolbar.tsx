"use client";

import { ItemListSearch } from "@/components/shared/listings/ItemListSearch";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { FilterChips } from "@/components/ui/filter-chips";
import { FormSelect } from "@/components/ui/form-select";
import {
  PRODUCT_FISCAL_FILTERS,
  PRODUCT_FISCAL_FILTER_LABEL,
  type ProductFiscalFilter,
} from "@/lib/products/product-list-filters";
import type { ProductListFiltersState } from "@/components/products/list/use-product-list-filters";

const FISCAL_OPTIONS = PRODUCT_FISCAL_FILTERS.map((value) => ({
  value,
  label: PRODUCT_FISCAL_FILTER_LABEL[value],
}));

function isFiscalFilter(value: string): value is ProductFiscalFilter {
  return PRODUCT_FISCAL_FILTERS.some((filter) => filter === value);
}

/** Busca, fornecedor, fiscal e os chips de situação de Meus Produtos. */
export function ProductsToolbar({
  list,
  showFiscal,
}: {
  list: ProductListFiltersState;
  /** `false` no Simples: ICMS-ST, monofásico e importado não se aplicam. */
  showFiscal: boolean;
}) {
  const shown = list.filtered.length;
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start">
        <ItemListSearch
          value={list.filters.query}
          onChange={list.setQuery}
          placeholder="Buscar por SKU, título, NCM ou fornecedor…"
          className="sm:min-w-[16rem] sm:flex-1"
        />
        <Combobox
          aria-label="Fornecedor"
          value={list.filters.supplierId}
          onValueChange={list.setSupplierId}
          options={list.supplierOptions}
          placeholder="Todos os fornecedores"
          searchPlaceholder="Buscar fornecedor…"
          emptyMessage="Nenhum fornecedor com esse nome."
          className="sm:w-64"
        />
        {showFiscal ? (
          <FormSelect
            aria-label="Filtro fiscal"
            value={list.filters.fiscal}
            onValueChange={(value) => {
              if (isFiscalFilter(value)) list.setFiscal(value);
            }}
            options={FISCAL_OPTIONS}
            className="sm:w-56"
          />
        ) : null}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {/* No celular os chips rolam na horizontal em vez de quebrar em
            várias linhas e empurrar a lista para baixo. */}
        <FilterChips
          ariaLabel="Situação do cadastro"
          value={list.filters.situation}
          onValueChange={list.setSituation}
          chips={list.chips}
          className="-mx-1 flex-nowrap overflow-x-auto px-1 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
        />
        <p className="flex shrink-0 items-center gap-1 text-xs text-[var(--muted-foreground)]">
          <span className="tabular-nums">
            {shown.toLocaleString("pt-BR")} de{" "}
            {list.totalCount.toLocaleString("pt-BR")}{" "}
            {list.totalCount === 1 ? "produto" : "produtos"}
          </span>
          {list.isFiltering ? (
            <>
              <span aria-hidden>·</span>
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 text-xs"
                onClick={list.clear}
              >
                Limpar filtros
              </Button>
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}
