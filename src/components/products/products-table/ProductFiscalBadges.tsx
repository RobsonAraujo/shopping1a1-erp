"use client";

import { Badge } from "@/components/ui/badge";
import type { ProductView } from "@/lib/products/product-data";
import type { IcmsIncentiveRule } from "@/lib/tax-incentives/types";
import {
  IcmsIncentiveBadge,
  icmsIncentiveRuleFor,
} from "@/components/products/products-table/IcmsIncentiveBadge";

type FiscalProduct = Pick<
  ProductView,
  "hasIcmsSt" | "isMonophasic" | "isImported" | "ncm" | "icmsIncentiveExcluded"
>;

/**
 * Só os marcadores fiscais que valem para o produto, em selo neutro: ter
 * ICMS-ST não é "bom" nem "ruim", então nada de verde para "Sim".
 */
export function ProductFiscalBadges({
  product,
  incentiveByNcm,
  showEmpty = false,
}: {
  product: FiscalProduct;
  incentiveByNcm?: ReadonlyMap<string, IcmsIncentiveRule>;
  /** Mostra "—" quando nenhum marcador vale (célula de tabela). */
  showEmpty?: boolean;
}) {
  const flags = [
    product.hasIcmsSt ? "ICMS-ST" : null,
    product.isMonophasic ? "Monofásico" : null,
    product.isImported ? "Importado" : null,
  ].filter((flag): flag is string => flag !== null);
  const hasIncentive = icmsIncentiveRuleFor(product, incentiveByNcm) !== null;

  if (flags.length === 0 && !hasIncentive) {
    return showEmpty ? (
      <span className="text-[var(--muted-foreground)]">—</span>
    ) : null;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {flags.map((flag) => (
        <Badge key={flag} variant="secondary" className="text-[10px]">
          {flag}
        </Badge>
      ))}
      <IcmsIncentiveBadge product={product} incentiveByNcm={incentiveByNcm} />
    </div>
  );
}
