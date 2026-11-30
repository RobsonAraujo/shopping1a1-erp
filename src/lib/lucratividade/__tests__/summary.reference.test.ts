/**
 * Teste de referência do núcleo financeiro: o valor esperado só muda com
 * aprovação registrada em docs/CORE_BUSINESS_RULES.md (histórico da regra).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeFinancialMargin } from "@/lib/pricing/financial-margin";
import { computeMarginSummary } from "@/lib/lucratividade/margin-summary";
import { averageShippingPerUnit } from "@/lib/lucratividade/sales-mix";

/** Anúncio com exatamente `marginPercent`% de margem num preço de `price`. */
function row(opts: {
  price?: number;
  marginPercent: number;
  units?: number;
  productCost?: number | null;
  taxRatePercent?: number | null;
  afterAdsPercent?: number | null;
  kitMissingSkus?: string[];
}) {
  const price = opts.price ?? 100;
  const productCost = opts.productCost === undefined ? 0 : opts.productCost;
  const taxRatePercent = opts.taxRatePercent === undefined ? 0 : opts.taxRatePercent;
  const breakdown = computeFinancialMargin({
    salePrice: price,
    mlFeeAmount: price * (1 - opts.marginPercent / 100),
    shippingCost: 0,
    productCost,
    extraCosts: 0,
    taxRatePercent,
  });
  const units = opts.units ?? 1;
  const afterAds = opts.afterAdsPercent ?? null;
  return {
    breakdown,
    productCost,
    taxRatePercent,
    kitMissingSkus: opts.kitMissingSkus,
    adsMetricsAvailable: afterAds !== null,
    marginAfterAdsPercent: afterAds,
    marginAfterAdsValue: afterAds !== null ? (price * afterAds) / 100 : null,
    periodUnitsSold: units,
    periodRevenue: price * units,
  };
}

describe("LUC-09 · média da Lucratividade", () => {
  it("LUC-09 · período: ponderada pelo faturamento — 17% em 1 un. + 5% em 100 un. = 5,12%", () => {
    const s = computeMarginSummary(
      [row({ marginPercent: 17, units: 1 }), row({ marginPercent: 5, units: 100 })],
      { weighted: true },
    );
    assert.equal(s.contributionPercent, 5.12);
    assert.equal(s.contributionValueTotal, 517);
  });

  it("LUC-09 · período: pesa por receita, não por unidade — (100 + 30) ÷ 1.100 = 11,82%", () => {
    const s = computeMarginSummary(
      [
        row({ price: 1000, marginPercent: 10, units: 1 }),
        row({ price: 10, marginPercent: 30, units: 10 }),
      ],
      { weighted: true },
    );
    assert.equal(s.contributionPercent, 11.82);
  });

  it("LUC-09 · preço de hoje: média simples — (17 + 5) ÷ 2 = 11%", () => {
    const s = computeMarginSummary(
      [row({ marginPercent: 17, units: 1 }), row({ marginPercent: 5, units: 100 })],
      { weighted: false },
    );
    assert.equal(s.contributionPercent, 11);
  });

  it("LUC-09 · sem custo, sem alíquota e kit incompleto ficam fora da média", () => {
    const s = computeMarginSummary(
      [
        row({ marginPercent: 10, units: 10 }),
        row({ marginPercent: 60, units: 5, productCost: null }),
        row({ marginPercent: 40, units: 3, taxRatePercent: null }),
        row({ marginPercent: 50, units: 2, kitMissingSkus: ["A"] }),
      ],
      { weighted: true },
    );
    assert.equal(s.contributionPercent, 10);
    assert.deepEqual(s.excluded.byReason, {
      missing_cost: 1,
      missing_tax: 1,
      kit_incomplete: 1,
      incomplete: 0,
    });
  });

  it("LUC-09 · após ADS: só anúncios com ADS disponível entram", () => {
    const s = computeMarginSummary(
      [
        row({ marginPercent: 20, units: 1, afterAdsPercent: 10 }),
        row({ marginPercent: 20, units: 1 }),
      ],
      { weighted: true },
    );
    assert.equal(s.afterAdsPercent, 10);
    assert.equal(s.afterAdsIncludedCount, 1);
  });
});

describe("LUC-08 · frete por unidade no período (Flex)", () => {
  it("LUC-08 · venda Flex não paga a cotação: 10 un., 4 Flex, cotação 20 → 12 por unidade", () => {
    assert.equal(averageShippingPerUnit(20, 10, 4), 12);
    assert.equal(averageShippingPerUnit(20, 10, 0), 20);
    assert.equal(averageShippingPerUnit(20, 10, 10), 0);
  });
});
