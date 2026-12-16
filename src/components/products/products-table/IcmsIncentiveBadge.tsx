"use client";

import { Badge } from "@/components/ui/badge";
import { formatFinancialPercent } from "@/lib/pricing/financial-margin";
import type { ProductView } from "@/lib/products/product-data";
import { normalizeNcm } from "@/lib/tax-incentives/ncm";
import type { IcmsIncentiveRule } from "@/lib/tax-incentives/types";

type IncentiveProduct = Pick<ProductView, "ncm" | "icmsIncentiveExcluded">;

/** Incentivo de ICMS que vale para o produto (null se não há ou se ele é "não se aplica"). */
export function icmsIncentiveRuleFor(
  product: IncentiveProduct,
  incentiveByNcm?: ReadonlyMap<string, IcmsIncentiveRule>,
): IcmsIncentiveRule | null {
  if (product.icmsIncentiveExcluded) return null;
  const ncm = normalizeNcm(product.ncm);
  return (ncm ? incentiveByNcm?.get(ncm) : undefined) ?? null;
}

/** Selo "Incentivo 12%" do NCM do produto (some se o produto é "não se aplica"). */
export function IcmsIncentiveBadge({
  product,
  incentiveByNcm,
}: {
  product: IncentiveProduct;
  incentiveByNcm?: ReadonlyMap<string, IcmsIncentiveRule>;
}) {
  const rule = icmsIncentiveRuleFor(product, incentiveByNcm);
  if (!rule) return null;
  return (
    <Badge
      variant="secondary"
      className="text-[10px]"
      title={`Incentivo fiscal de ICMS do NCM: ${formatFinancialPercent(rule.ratePercent)} nas vendas internas${rule.appliesTo === "contribuinte" ? " (só contribuinte)" : ""}`}
    >
      Incentivo {formatFinancialPercent(rule.ratePercent)}
    </Badge>
  );
}
