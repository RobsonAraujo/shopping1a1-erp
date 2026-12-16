"use client";

import { Pencil, Power, PowerOff, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PlanningInfoTrigger } from "@/components/shared/metrics/PlanningInfoTrigger";
import { ProductThumbnail } from "@/components/products/ProductThumbnail";
import { ListingOptionChips } from "@/components/products/ListingOptionChips";
import { ItemPageLink } from "@/components/shared/listings/ItemPageLink";
import { itemListSearchEmptyMessage } from "@/components/shared/listings/ItemListSearch";
import { SortableTh } from "@/components/ui/sortable-th";
import { formatFinancialMoney, formatFinancialPercent } from "@/lib/pricing/financial-margin";
import type { ProductsTableProps } from "@/components/products/products-table/types";
import { IcmsIncentiveBadge } from "@/components/products/products-table/IcmsIncentiveBadge";
import { ProductsTableSkeletonRows } from "@/components/products/products-table/ProductsTableSkeleton";
import { cn } from "@/lib/utils";

export function ProductsTableDesktop({
  loading,
  sortedProducts,
  filteredProducts,
  searchQuery,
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
  const columnCount = showFiscalFlags ? 9 : 6;
  return (
    <Card className="overflow-hidden p-0 shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[62rem] text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--muted)]/80 text-left text-xs text-[var(--muted-foreground)]">
            <tr>
              <SortableTh
                label="SKU"
                sortKey="sku"
                sort={sort}
                onSortChange={onSortChange}
                align="left"
                className="px-4 py-3 font-semibold uppercase tracking-wide"
              />
              <SortableTh
                label="NCM"
                sortKey="ncm"
                sort={sort}
                onSortChange={onSortChange}
                align="left"
                className="px-4 py-3 font-semibold uppercase tracking-wide"
              />
              <SortableTh
                label="Custo precificação"
                sortKey="pricingCost"
                sort={sort}
                onSortChange={onSortChange}
                align="right"
                className="px-4 py-3 font-semibold uppercase tracking-wide"
              />
              <SortableTh
                label="Imposto %"
                sortKey="taxPercent"
                sort={sort}
                onSortChange={onSortChange}
                align="right"
                className="px-4 py-3 font-semibold uppercase tracking-wide"
              />
              <SortableTh
                label="PMA"
                sortKey="pmaPrice"
                sort={sort}
                onSortChange={onSortChange}
                align="right"
                className="px-4 py-3 font-semibold uppercase tracking-wide"
              />
              {showFiscalFlags ? (
                <>
                  <th className="px-4 py-3 text-center font-semibold uppercase tracking-wide">ST</th>
                  <th className="px-4 py-3 text-center font-semibold uppercase tracking-wide">Mono</th>
                  <th className="px-4 py-3 text-center font-semibold uppercase tracking-wide">
                    Import.
                  </th>
                </>
              ) : null}
              <th className="px-4 py-3 text-right font-semibold uppercase tracking-wide">Ações</th>
            </tr>
          </thead>
          <tbody className="bg-[var(--card)]">
            {loading ? (
              <tr>
                <td colSpan={columnCount} className="p-0">
                  <ProductsTableSkeletonRows />
                </td>
              </tr>
            ) : filteredProducts.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className="px-4 py-10 text-center text-[var(--muted-foreground)]">
                  {sortedProducts.length === 0
                    ? "Nenhum produto cadastrado. Importe SKUs dos anúncios ou crie um novo."
                    : itemListSearchEmptyMessage(searchQuery, "produto")}
                </td>
              </tr>
            ) : (
              filteredProducts.map((product) => (
                <tr
                  key={product.mlItemId}
                  className={cn(
                    "border-t border-[var(--border)] transition-colors hover:bg-[var(--muted)]/25",
                    product.needsCostReview && "bg-amber-50/40",
                  )}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <ItemPageLink
                        mlItemId={product.mlItemId}
                        tabIndex={-1}
                        aria-hidden
                        className="shrink-0"
                      >
                        <ProductThumbnail
                          src={product.imageUrl}
                          alt={product.sku ?? product.mlItemId}
                          size={40}
                        />
                      </ItemPageLink>
                      <div className="min-w-0">
                        <ItemPageLink
                          mlItemId={product.mlItemId}
                          title="Abrir a página do anúncio"
                          className="font-medium"
                        >
                          {product.sku ?? product.mlItemId}
                        </ItemPageLink>
                        {!product.active || product.needsCostReview ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {!product.active ? (
                              <Badge variant="muted" dot className="text-[10px]">
                                Inativo
                              </Badge>
                            ) : null}
                            {product.needsCostReview ? (
                              <Badge variant="warning" dot className="text-[10px]">
                                Custo pendente
                              </Badge>
                            ) : null}
                          </div>
                        ) : null}
                        <ListingOptionChips
                          options={product.options}
                          removingId={removingOptionId}
                          onRemoveDuplicate={
                            onRemoveDuplicateOption
                              ? (option) => onRemoveDuplicateOption(product, option)
                              : undefined
                          }
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[var(--muted-foreground)]">
                    <div className="flex flex-col items-start gap-1">
                      <span>{product.ncm ?? "—"}</span>
                      {showFiscalFlags ? (
                        <IcmsIncentiveBadge product={product} incentiveByNcm={incentiveByNcm} />
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div className="flex items-center justify-end gap-1">
                      {product.pricingCost !== null
                        ? formatFinancialMoney(product.pricingCost)
                        : "—"}
                      <PlanningInfoTrigger content={formatPricingCostExplainer(product)} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div className="flex items-center justify-end gap-1">
                      {product.taxPercent !== null
                        ? formatFinancialPercent(product.taxPercent)
                        : "—"}
                      <PlanningInfoTrigger content={taxPercentExplainer(product)} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {product.pmaPrice !== null ? (
                      formatFinancialMoney(product.pmaPrice)
                    ) : (
                      <span className="text-[var(--muted-foreground)]">—</span>
                    )}
                  </td>
                  {showFiscalFlags ? (
                    <>
                      <td className="px-4 py-3 text-center">
                        <Badge
                          variant={product.hasIcmsSt ? "success" : "muted"}
                          dot={product.hasIcmsSt}
                          className="min-w-[2.5rem]"
                        >
                          {product.hasIcmsSt ? "Sim" : "Não"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge
                          variant={product.isMonophasic ? "success" : "muted"}
                          dot={product.isMonophasic}
                          className="min-w-[2.5rem]"
                        >
                          {product.isMonophasic ? "Sim" : "Não"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge
                          variant={product.isImported ? "success" : "muted"}
                          dot={product.isImported}
                          className="min-w-[2.5rem]"
                        >
                          {product.isImported ? "Sim" : "Não"}
                        </Badge>
                      </td>
                    </>
                  ) : null}
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Editar ${product.sku ?? product.mlItemId}`}
                        onClick={() => onEdit(product)}
                      >
                        <Pencil className="size-4" aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={
                          product.active
                            ? `Desativar ${product.sku ?? product.mlItemId}`
                            : `Ativar ${product.sku ?? product.mlItemId}`
                        }
                        onClick={() => onToggleActive(product.mlItemId, !product.active)}
                      >
                        {product.active ? (
                          <Power className="size-4" aria-hidden />
                        ) : (
                          <PowerOff className="size-4" aria-hidden />
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={syncingSkuId === product.mlItemId}
                        aria-label={`Sincronizar SKU de ${product.sku ?? product.mlItemId}`}
                        title="Sincronizar SKU com o anúncio no Mercado Livre"
                        onClick={() => onSyncSku(product.mlItemId)}
                      >
                        <RefreshCw
                          className={cn(
                            "size-4",
                            syncingSkuId === product.mlItemId && "animate-spin",
                          )}
                          aria-hidden
                        />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remover ${product.sku ?? product.mlItemId}`}
                        onClick={() => onDelete(product.mlItemId)}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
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
