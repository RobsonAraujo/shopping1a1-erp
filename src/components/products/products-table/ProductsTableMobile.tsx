"use client";

import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { PlanningInfoTrigger } from "@/components/shared/metrics/PlanningInfoTrigger";
import { formatFinancialMoney, formatFinancialPercent } from "@/lib/pricing/financial-margin";
import type { ProductsTableProps } from "@/components/products/products-table/types";
import { ProductFiscalBadges } from "@/components/products/products-table/ProductFiscalBadges";
import { ProductIdentity } from "@/components/products/products-table/ProductIdentity";
import { ProductRowActions } from "@/components/products/products-table/ProductRowActions";
import { ProductsTableEmpty } from "@/components/products/products-table/ProductsTableEmpty";
import { ProductsTableSkeletonRows } from "@/components/products/products-table/ProductsTableSkeleton";
import { cn } from "@/lib/utils";

function Metric({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-[var(--muted-foreground)]">{label}</dt>
      <dd className="mt-0.5 flex items-center gap-1 text-sm font-medium tabular-nums">
        {children}
      </dd>
    </div>
  );
}

export function ProductsTableMobile({
  loading,
  products,
  emptyMessage,
  onClearFilters,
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

  if (products.length === 0) {
    return (
      <Card className="p-0">
        <ProductsTableEmpty message={emptyMessage} onClearFilters={onClearFilters} />
      </Card>
    );
  }

  return (
    <ul className="space-y-3">
      {products.map((product) => (
        <li key={product.mlItemId}>
          <Card
            className={cn(
              "p-4 shadow-sm",
              !product.active && "text-[var(--muted-foreground)]",
            )}
          >
            <ProductIdentity
              product={product}
              thumbnailSize={44}
              removingOptionId={removingOptionId}
              onRemoveDuplicateOption={onRemoveDuplicateOption}
            />

            <dl className="mt-3 grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-3">
              <Metric label="Custo">
                {product.pricingCost !== null ? formatFinancialMoney(product.pricingCost) : "—"}
                <PlanningInfoTrigger content={formatPricingCostExplainer(product)} label="Como o custo é calculado" />
              </Metric>
              <Metric label="Imposto">
                {product.taxPercent !== null ? formatFinancialPercent(product.taxPercent) : "—"}
                <PlanningInfoTrigger content={taxPercentExplainer(product)} label="Como o imposto é calculado" />
              </Metric>
              <Metric label="PMA">
                {product.pmaPrice !== null ? formatFinancialMoney(product.pmaPrice) : "—"}
              </Metric>
            </dl>

            <p className="mt-3 text-xs text-[var(--muted-foreground)]">
              {product.supplierName ?? "Sem fornecedor"} · NCM {product.ncm ?? "—"}
            </p>
            {showFiscalFlags ? (
              <div className="mt-2 empty:hidden">
                <ProductFiscalBadges product={product} incentiveByNcm={incentiveByNcm} />
              </div>
            ) : null}

            <div className="mt-3 border-t border-[var(--border)] pt-2">
              <ProductRowActions
                product={product}
                syncing={syncingSkuId === product.mlItemId}
                onEdit={() => onEdit(product)}
                onSyncSku={() => onSyncSku(product.mlItemId)}
                onToggleActive={() => onToggleActive(product.mlItemId, !product.active)}
                onDelete={() => onDelete(product.mlItemId)}
              />
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
