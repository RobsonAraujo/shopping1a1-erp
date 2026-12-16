"use client";

import type { MouseEvent } from "react";
import { Card } from "@/components/ui/card";
import { SortableTh } from "@/components/ui/sortable-th";
import { PlanningInfoTrigger } from "@/components/shared/metrics/PlanningInfoTrigger";
import { formatFinancialMoney, formatFinancialPercent } from "@/lib/pricing/financial-margin";
import type { ProductsTableProps } from "@/components/products/products-table/types";
import { ProductFiscalBadges } from "@/components/products/products-table/ProductFiscalBadges";
import { ProductIdentity } from "@/components/products/products-table/ProductIdentity";
import { ProductRowActions } from "@/components/products/products-table/ProductRowActions";
import { ProductsTableEmpty } from "@/components/products/products-table/ProductsTableEmpty";
import { ProductsTableSkeletonRows } from "@/components/products/products-table/ProductsTableSkeleton";
import { cn } from "@/lib/utils";

const TH_CLASS = "px-4 py-3 font-medium";
const DASH = <span className="text-[var(--muted-foreground)]">—</span>;

/**
 * Clique na linha abre a edição — menos quando cai num link ou botão da
 * linha, quando vem de um popover (o evento do React atravessa o portal) ou
 * quando a pessoa só estava selecionando texto para copiar.
 */
function isRowClickForEdit(event: MouseEvent<HTMLTableRowElement>): boolean {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  if (!event.currentTarget.contains(target)) return false;
  if (target.closest("a, button, input, select, textarea")) return false;
  return !window.getSelection()?.toString();
}

export function ProductsTableDesktop({
  loading,
  products,
  emptyMessage,
  onClearFilters,
  sort,
  onSortChange,
  formatPricingCostExplainer,
  taxPercentExplainer,
  showFiscalFlags = true,
  incentiveByNcm,
  onEdit,
  onDelete,
  onToggleActive,
  onSyncSku,
  syncingSkuId,
  onRemoveDuplicateOption,
  removingOptionId,
}: ProductsTableProps) {
  const columnCount = showFiscalFlags ? 8 : 7;
  return (
    <Card className="overflow-hidden p-0 shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[64rem] text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--muted)]/60 text-left text-xs text-[var(--muted-foreground)]">
            <tr>
              <SortableTh label="Produto" sortKey="sku" sort={sort} onSortChange={onSortChange} align="left" className={TH_CLASS} />
              <SortableTh label="Fornecedor" sortKey="supplier" sort={sort} onSortChange={onSortChange} align="left" className={TH_CLASS} />
              <SortableTh label="NCM" sortKey="ncm" sort={sort} onSortChange={onSortChange} align="left" className={TH_CLASS} />
              <SortableTh label="Custo" sortKey="pricingCost" sort={sort} onSortChange={onSortChange} align="right" className={TH_CLASS} />
              <SortableTh label="Imposto" sortKey="taxPercent" sort={sort} onSortChange={onSortChange} align="right" className={TH_CLASS} />
              <SortableTh label="PMA" sortKey="pmaPrice" sort={sort} onSortChange={onSortChange} align="right" className={TH_CLASS} />
              {showFiscalFlags ? <th className={TH_CLASS}>Fiscal</th> : null}
              <th className={cn(TH_CLASS, "text-right")}>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody className="bg-[var(--card)]">
            {loading ? (
              <tr>
                <td colSpan={columnCount} className="p-0">
                  <ProductsTableSkeletonRows />
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className="p-0">
                  <ProductsTableEmpty message={emptyMessage} onClearFilters={onClearFilters} />
                </td>
              </tr>
            ) : (
              products.map((product) => (
                <tr
                  key={product.mlItemId}
                  onClick={(event) => {
                    if (isRowClickForEdit(event)) onEdit(product);
                  }}
                  className={cn(
                    "cursor-pointer border-t border-[var(--border)] align-middle transition-colors hover:bg-[var(--muted)]/30",
                    !product.active && "text-[var(--muted-foreground)]",
                  )}
                >
                  <td className="px-4 py-3">
                    <ProductIdentity
                      product={product}
                      thumbnailSize={40}
                      removingOptionId={removingOptionId}
                      onRemoveDuplicateOption={onRemoveDuplicateOption}
                    />
                  </td>
                  <td className="max-w-[12rem] px-4 py-3">
                    {product.supplierName ? (
                      <span className="line-clamp-2" title={product.supplierName}>
                        {product.supplierName}
                      </span>
                    ) : (
                      DASH
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[var(--muted-foreground)]">
                    {product.ncm ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div className="flex items-center justify-end gap-1">
                      {product.pricingCost !== null ? formatFinancialMoney(product.pricingCost) : DASH}
                      <PlanningInfoTrigger content={formatPricingCostExplainer(product)} label="Como o custo é calculado" />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div className="flex items-center justify-end gap-1">
                      {product.taxPercent !== null ? formatFinancialPercent(product.taxPercent) : DASH}
                      <PlanningInfoTrigger content={taxPercentExplainer(product)} label="Como o imposto é calculado" />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {product.pmaPrice !== null ? formatFinancialMoney(product.pmaPrice) : DASH}
                  </td>
                  {showFiscalFlags ? (
                    <td className="px-4 py-3">
                      <ProductFiscalBadges product={product} incentiveByNcm={incentiveByNcm} showEmpty />
                    </td>
                  ) : null}
                  <td className="px-4 py-2">
                    <ProductRowActions
                      product={product}
                      syncing={syncingSkuId === product.mlItemId}
                      onEdit={() => onEdit(product)}
                      onSyncSku={() => onSyncSku(product.mlItemId)}
                      onToggleActive={() => onToggleActive(product.mlItemId, !product.active)}
                      onDelete={() => onDelete(product.mlItemId)}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
