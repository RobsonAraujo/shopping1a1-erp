import { formatMoney, formatPercent } from "@/lib/rotina/format";
import type { RotinaRuleKey } from "@/lib/rotina/rules/rule-registry";
import type { RotinaActionView } from "@/lib/rotina/view/view";

/**
 * Os números de uma ação na tela, sem repetir nada.
 *
 * - `actionKeyFigure`: o alvo, ao lado da frase da tarefa na linha fechada
 *   ("Suba para R$ 109,90"). Some quando a linha abre, porque o painel do piso
 *   (ou da subida) mostra o mesmo número em destaque.
 * - `actionFigures`: a grade "Números do anúncio" da linha aberta. Pula o que a
 *   frase da tarefa já diz (ex.: o TACOS em "Revisar ADS"). No anúncio parado
 *   ("Sem venda recente") o ADS ganha célula própria: ligar ou reforçar o ADS é
 *   uma das saídas.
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
    case "no_recent_sales": {
      const floorPrice = floor?.effectivePrice ?? null;
      if (floorPrice === null || listing.salePrice === null) return null;
      return floorPrice < listing.salePrice ? `Dá para baixar até ${formatMoney(floorPrice)}` : null;
    }
    default:
      return null;
  }
}

/** Regras em que o "gastou sem vender" aparece no lugar do TACOS. */
const TACOS_MISSING_RULES = new Set<RotinaRuleKey>(["margin_below_min", "no_recent_sales"]);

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
  // Gastou sem vender: o TACOS não existe, mas o gasto é o que importa.
  if (listing.tacosMissing === "spend_without_sales" && TACOS_MISSING_RULES.has(action.rule)) {
    return {
      key: "tacos",
      label,
      value: "—",
      hint: `${formatMoney(listing.adsCost ?? 0)} gastos sem venda`,
      warn: true,
    };
  }
  // "Ajustar margem" sempre diz de onde veio o ADS da conta, mesmo sem TACOS.
  // No parado, a célula ADS já diz que não há ADS.
  if (action.rule !== "margin_below_min" || !listing.tacosMissing) return null;
  return {
    key: "tacos",
    label,
    value: listing.tacosMissing === "no_ads" ? "sem ADS" : "indisponível",
  };
}

/**
 * Célula ADS do anúncio parado: está no ADS e quanto gastou na janela. Gasto
 * sem venda fica só no TACOS, para não repetir o número; sem resposta do
 * Product Ads, o gasto não vale.
 */
function adsFigure(action: RotinaActionView): ActionFigure | null {
  if (action.rule !== "no_recent_sales") return null;
  const { listing } = action;
  const unavailable = listing.tacosMissing === "unavailable";
  const value = unavailable ? "Não respondeu" : (listing.adsLabel ?? "Fora do ADS");
  const cost = listing.adsCost ?? 0;
  const showCost = cost > 0 && !unavailable && listing.tacosMissing !== "spend_without_sales";
  const period = listing.adsPeriodDays ? ` em ${listing.adsPeriodDays} dias` : " gastos";
  return {
    key: "ads",
    label: "ADS",
    value,
    hint: showCost ? `${formatMoney(cost)}${period}` : undefined,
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
  const ads = adsFigure(action);
  if (ads) figures.push(ads);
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
