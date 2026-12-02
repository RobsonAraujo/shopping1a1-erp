import type { FinancialEvaluationRow } from "@/lib/lucratividade/evaluation/financial-evaluation-data";
import type { FinancialMarginLineKey } from "@/lib/pricing/financial-margin";

export type SaleSplitPartKey = "productCost" | "mlFee" | "shipping" | "tax" | "ads" | "extraCosts";

export type SaleSplitPart = {
  key: SaleSplitPartKey;
  label: string;
  /** Por unidade. Negativo = crédito (ex.: ressarcimento de ICMS-ST). */
  value: number;
};

/** Para onde vai o preço de uma venda. */
export type SaleSplit = {
  salePrice: number;
  parts: SaleSplitPart[];
  /** O que sobra por unidade; negativo = prejuízo. */
  leftover: number;
  leftoverPercent: number;
  /** `false` = o Product Ads não respondeu: a sobra é antes da publicidade. */
  includesAds: boolean;
};

const PART_LABELS: ReadonlyArray<[SaleSplitPartKey, string]> = [
  ["productCost", "Custo do produto"],
  ["mlFee", "Taxa do Mercado Livre"],
  ["shipping", "Frete"],
  ["tax", "Imposto"],
  ["ads", "Publicidade (ADS)"],
  ["extraCosts", "Custos extras"],
];

/**
 * Divide o preço de hoje nos custos de uma venda e no que sobra. Usa as linhas
 * da Lucratividade, então a sobra é a mesma margem de lá. `null` sem conta.
 */
export function buildSaleSplit(
  row: Pick<
    FinancialEvaluationRow,
    "breakdown" | "adsMetricsAvailable" | "marginAfterAdsValue"
  >,
): SaleSplit | null {
  const { breakdown } = row;
  if (!breakdown || breakdown.salePrice <= 0) return null;

  const valueOf = (key: FinancialMarginLineKey) =>
    breakdown.lines.find((line) => line.key === key)?.value ?? 0;
  const includesAds = row.adsMetricsAvailable && row.marginAfterAdsValue !== null;
  const leftover = includesAds ? (row.marginAfterAdsValue ?? 0) : breakdown.marginValue;

  const values: Record<SaleSplitPartKey, number> = {
    productCost: valueOf("productCost"),
    // O desconto de tarifa vem numa linha própria, negativa.
    mlFee: valueOf("mlFee") + valueOf("mlFeeRebate"),
    shipping: valueOf("shipping"),
    tax: valueOf("tax"),
    ads: includesAds ? valueOf("ads") : 0,
    extraCosts: valueOf("extraCosts"),
  };

  return {
    salePrice: breakdown.salePrice,
    parts: PART_LABELS.map(([key, label]) => ({ key, label, value: values[key] })).filter(
      (part) => Math.abs(part.value) >= 0.005,
    ),
    leftover,
    leftoverPercent: (leftover / breakdown.salePrice) * 100,
    includesAds,
  };
}
