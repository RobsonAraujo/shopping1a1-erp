import { formatMoney, formatPercent } from "@/lib/rotina/format";
import type { RotinaActionView } from "@/lib/rotina/view/view";

/**
 * Os números de uma ação na tela, sem repetir nada.
 *
 * - `actionKeyFigure`: o alvo, ao lado da frase da tarefa na linha fechada
 *   ("Suba para R$ 109,90"). Some quando a linha abre, porque o painel do piso
 *   (ou da subida) mostra o mesmo número em destaque.
 * - `actionFigures`: a grade "Números do anúncio" da linha aberta. Pula o que a
 *   frase da tarefa já diz (ex.: o TACOS em "Revisar ADS").
 */

export type ActionFigure = {
  key: string;
  label: string;
  value: string;
  /** Texto menor embaixo do valor ("meta 10%"). */
  hint?: string;
  /** Pede atenção (âmbar): TACOS acima da meta, ADS gastando sem vender. */
  warn?: boolean;
};

/** Margem que a frase de "Ajustar margem" usa: a MC quando o ADS não serve. */
function marginHeadlineUsesMc(action: RotinaActionView): boolean {
  const missing = action.listing.tacosMissing;
  return missing === "unavailable" || missing === "spend_without_sales";
}

export function actionKeyFigure(action: RotinaActionView): string | null {
  const { listing, floor, catalog } = action;
  switch (action.rule) {
    case "margin_below_min": {
      const floorPrice = floor?.effectivePrice ?? null;
      if (floorPrice === null || listing.salePrice === null) return null;
      return floorPrice > listing.salePrice ? `Suba para ${formatMoney(floorPrice)}` : null;
    }
    case "catalog_losing":
      return catalog?.priceToWin != null ? `Para ganhar: ${formatMoney(catalog.priceToWin)}` : null;
    case "catalog_shared":
      return catalog?.priceToWin != null
        ? `Para ganhar sozinho: ${formatMoney(catalog.priceToWin)}`
        : null;
    case "catalog_raise_price":
      return action.raisePanel
        ? `Ganhar sozinho até ~${formatMoney(action.raisePanel.winCeiling)}`
        : null;
    case "promo_missing":
    case "promo_expiring":
      return floor?.maxDiscountPercent != null && floor.discountBase !== null
        ? `Desconto até ${floor.maxDiscountPercent}%`
        : null;
    default:
      return null;
  }
}

function tacosFigure(action: RotinaActionView): ActionFigure | null {
  const { listing } = action;
  const label = listing.adsPeriodDays ? `TACOS ${listing.adsPeriodDays} dias` : "TACOS";
  if (listing.tacosPercent !== null) {
    if (action.rule === "tacos_above") return null;
    return {
      key: "tacos",
      label,
      value: formatPercent(listing.tacosPercent),
      hint: `meta ${formatPercent(listing.tacosTargetPercent)}`,
      warn: listing.tacosPercent > listing.tacosTargetPercent,
    };
  }
  // "Ajustar margem" sempre diz de onde veio o ADS da conta, mesmo sem TACOS.
  if (action.rule !== "margin_below_min" || !listing.tacosMissing) return null;
  if (listing.tacosMissing === "spend_without_sales") {
    return {
      key: "tacos",
      label,
      value: "—",
      hint: `${formatMoney(listing.adsCost ?? 0)} gastos sem venda`,
      warn: true,
    };
  }
  return {
    key: "tacos",
    label,
    value: listing.tacosMissing === "no_ads" ? "sem ADS" : "indisponível",
  };
}

export function actionFigures(action: RotinaActionView): ActionFigure[] {
  const { listing, rule } = action;
  const figures: ActionFigure[] = [];
  const marginRule = rule === "margin_below_min";

  // A frase de "Abaixo do PMA" e o detalhe de "Renovar promoção" já dizem o preço.
  if (listing.salePrice !== null && rule !== "below_pma" && rule !== "promo_expiring") {
    figures.push({ key: "price", label: "Preço hoje", value: formatMoney(listing.salePrice) });
  }
  if (listing.marginPercent !== null && !(marginRule && marginHeadlineUsesMc(action))) {
    figures.push({ key: "mc", label: "MC", value: formatPercent(listing.marginPercent) });
  }
  if (listing.marginAfterAdsPercent !== null && !(marginRule && !marginHeadlineUsesMc(action))) {
    figures.push({
      key: "afterAds",
      label: "Margem após ADS",
      value: formatPercent(listing.marginAfterAdsPercent),
    });
  }
  const tacos = tacosFigure(action);
  if (tacos) figures.push(tacos);
  if (rule === "tacos_above" && listing.tacosPercent !== null && listing.adsCost !== null) {
    figures.push({
      key: "adsCost",
      label: listing.adsPeriodDays ? `Gasto de ADS em ${listing.adsPeriodDays} dias` : "Gasto de ADS",
      value: formatMoney(listing.adsCost),
    });
  }
  if (listing.pmaPrice !== null && rule !== "below_pma") {
    figures.push({ key: "pma", label: "PMA", value: formatMoney(listing.pmaPrice) });
  }
  return figures;
}
