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
import { formatFinancialMoney, formatFinancialPercent } from "@/lib/pricing/financial-margin";
import type { ProductsTableProps } from "@/components/products/products-table/types";
import { IcmsIncentiveBadge } from "@/components/products/products-table/IcmsIncentiveBadge";
import { ProductsTableSkeletonRows } from "@/components/products/products-table/ProductsTableSkeleton";
import { cn } from "@/lib/utils";

function FlagBadge({ label, active }: { label: string; active: boolean }) {
  if (!active) return null;
  return (
    <Badge variant="success" dot className="text-[10px]">
      {label}
    </Badge>
  );
}

export function ProductsTableMobile({
  loading,
  sortedProducts,
  filteredProducts,
  searchQuery,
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
  if (loading) {
    return (
      <Card className="p-0">
        <ProductsTableSkeletonRows />
      </Card>
    );
  }

  if (filteredProducts.length === 0) {
    return (
      <Card className="px-4 py-10 text-center text-sm text-[var(--muted-foreground)]">
        {sortedProducts.length === 0
          ? "Nenhum produto cadastrado. Importe SKUs dos anúncios ou crie um novo."
          : itemListSearchEmptyMessage(searchQuery, "produto")}
      </Card>
    );
  }

  return (
    <ul className="space-y-3">
      {filteredProducts.map((product) => (
        <li key={product.mlItemId}>
          <Card
            className={cn(
              "p-4 shadow-sm",
              product.needsCostReview && "bg-amber-50/40",
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <ItemPageLink
                  mlItemId={product.mlItemId}
                  tabIndex={-1}
                  aria-hidden
                  className="shrink-0"
                >
                  <ProductThumbnail
                    src={product.imageUrl}
                    alt={product.sku ?? product.mlItemId}
                    size={44}
                  />
                </ItemPageLink>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                    <ItemPageLink mlItemId={product.mlItemId}>
                      {product.sku ?? product.mlItemId}
                    </ItemPageLink>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                    NCM {product.ncm ?? "—"}
                    {showFiscalFlags ? (
                      <IcmsIncentiveBadge product={product} incentiveByNcm={incentiveByNcm} />
                    ) : null}
                  </p>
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
              <div className="flex shrink-0 gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label={`Editar ${product.sku ?? product.mlItemId}`}
                  onClick={() => onEdit(product)}
                >
                  <Pencil className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="outline"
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
                  variant="outline"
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
                  variant="outline"
                  size="icon-sm"
                  aria-label={`Remover ${product.sku ?? product.mlItemId}`}
                  onClick={() => onDelete(product.mlItemId)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-3">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-[var(--muted-foreground)]">
                  Custo precificação
                </p>
                <div className="mt-0.5 flex items-center gap-1 text-sm font-medium tabular-nums">
                  {product.pricingCost !== null
                    ? formatFinancialMoney(product.pricingCost)
                    : "—"}
                  <PlanningInfoTrigger content={formatPricingCostExplainer(product)} />
                </div>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-[var(--muted-foreground)]">
                  Imposto %
                </p>
                <div className="mt-0.5 flex items-center gap-1 text-sm font-medium tabular-nums">
                  {product.taxPercent !== null
                    ? formatFinancialPercent(product.taxPercent)
                    : "—"}
                  <PlanningInfoTrigger content={taxPercentExplainer(product)} />
                </div>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-[var(--muted-foreground)]">
                  PMA
                </p>
                <p className="mt-0.5 text-sm font-medium tabular-nums">
                  {product.pmaPrice !== null ? formatFinancialMoney(product.pmaPrice) : "—"}
                </p>
              </div>
            </div>

            {showFiscalFlags &&
            (product.hasIcmsSt || product.isMonophasic || product.isImported) ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                <FlagBadge label="ICMS-ST" active={product.hasIcmsSt} />
                <FlagBadge label="Monofásico" active={product.isMonophasic} />
                <FlagBadge label="Importado" active={product.isImported} />
              </div>
            ) : null}
          </Card>
        </li>
      ))}
    </ul>
  );
}
