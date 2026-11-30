/**
 * Teste de referência do núcleo financeiro: o valor esperado só muda com
 * aprovação registrada em docs/CORE_BUSINESS_RULES.md (histórico da regra).
 * Cada `it` começa pelo ID da regra. `DIV-xx` = comportamento atual travado
 * enquanto a divergência espera decisão.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeFinancialMargin,
  computeMarginAfterAds,
  computeMinSalePriceForTargetMargin,
  percentOfSale,
  roundMoney,
} from "@/lib/pricing/financial-margin";
import { computeTacosPercent } from "@/lib/mercadolibre/product-ads-metrics";
import { computeEffectivePricingCost } from "@/lib/pricing/product-pricing";
import {
  computeWholesaleFixedCosts,
  computeWholesalePricesForListing,
} from "@/lib/pricing/wholesale-pricing";

const CABO_10M = {
  salePrice: 33.17,
  mlFeeAmount: 4.31,
  shippingCost: 6.65,
  productCost: 11.97,
  extraCosts: 0.3,
  taxRatePercent: 12.25,
};

const CABO_PROMO = {
  salePrice: 26,
  mlFeeAmount: 3.38,
  mlFeeRebate: 1.56,
  shippingCost: 6.65,
  productCost: 11.97,
  extraCosts: 0,
  taxRatePercent: 0,
};

const SIMPLES_100 = {
  salePrice: 100,
  mlFeeAmount: 10,
  shippingCost: 5,
  productCost: 50,
  extraCosts: 0,
  taxRatePercent: 0,
};

function line(breakdown: ReturnType<typeof computeFinancialMargin>, key: string) {
  return breakdown.lines.find((l) => l.key === key)?.value;
}

describe("BASE-01 · arredondamento", () => {
  it("BASE-01 · roundMoney: 2 casas, meio para cima (+∞) no float", () => {
    assert.equal(roundMoney(10.125), 10.13);
    assert.equal(roundMoney(-10.125), -10.12);
    assert.equal(roundMoney(1.005), 1);
    assert.equal(roundMoney(4.063325), 4.06);
  });

  it("BASE-01 · percentOfSale: % sobre o preço de venda, 2 casas; preço ≤ 0 → null", () => {
    assert.equal(percentOfSale(5.88, 33.17), 17.73);
    assert.equal(percentOfSale(5, 0), null);
  });
});

describe("LUC-01 · margem de contribuição por unidade", () => {
  it("LUC-01 · Cabo 10m: imposto 4,06, custos 27,29, margem 5,88 (17,73%)", () => {
    const r = computeFinancialMargin(CABO_10M);
    assert.equal(line(r, "tax"), 4.06);
    assert.equal(r.totalCosts, 27.29);
    assert.equal(r.marginValue, 5.88);
    assert.equal(r.marginPercent, 17.73);
    assert.equal(r.isComplete, true);
  });

  it("LUC-01 · rebate da tarifa é crédito: 26 − (3,38 + 6,65 + 11,97 − 1,56) = 5,56 (21,38%)", () => {
    const r = computeFinancialMargin(CABO_PROMO);
    assert.equal(line(r, "mlFeeRebate"), -1.56);
    assert.equal(r.totalCosts, 20.44);
    assert.equal(r.marginValue, 5.56);
    assert.equal(r.marginPercent, 21.38);
  });

  it("LUC-01 · rebate limitado à tarifa bruta", () => {
    const r = computeFinancialMargin({ ...SIMPLES_100, mlFeeAmount: 1, mlFeeRebate: 5 });
    assert.equal(line(r, "mlFeeRebate"), -1);
    assert.equal(r.totalCosts, 50 + 5);
  });

  it("LUC-01 · imposto negativo (crédito) reduz o custo: −3% em R$ 100 → margem 38", () => {
    const r = computeFinancialMargin({ ...SIMPLES_100, taxRatePercent: -3 });
    assert.equal(line(r, "tax"), -3);
    assert.equal(r.totalCosts, 62);
    assert.equal(r.marginValue, 38);
    assert.equal(r.marginPercent, 38);
  });

  it("LUC-01 · sem custo do produto: conta com 0 e marca incompleto", () => {
    const r = computeFinancialMargin({ ...SIMPLES_100, productCost: null, taxRatePercent: 10 });
    assert.equal(r.isComplete, false);
    assert.deepEqual(r.missingFields, ["productCost"]);
    assert.equal(r.marginValue, 75);
  });
});

describe("LUC-02 · margem após ADS (TACOS)", () => {
  it("LUC-02 · % = MC% − TACOS (pontos); R$ = MC − preço × TACOS", () => {
    const margin = computeFinancialMargin(SIMPLES_100);
    const r = computeMarginAfterAds({
      marginBreakdown: margin,
      tacosPercent: 7,
      adsCost: 7,
      unitsSold: 1,
    });
    assert.equal(margin.marginPercent, 35);
    assert.equal(r?.marginAfterAdsPercent, 28);
    assert.equal(r?.marginAfterAdsValue, 28);
  });

  it("LUC-02 · ADS imputado pelo TACOS × preço, não pelo custo real por unidade", () => {
    const margin = computeFinancialMargin({
      ...SIMPLES_100,
      salePrice: 47.36,
      mlFeeAmount: 5,
      shippingCost: 6,
      productCost: 20,
    });
    const r = computeMarginAfterAds({
      marginBreakdown: margin,
      tacosPercent: 5.68,
      adsCost: 8.91,
      unitsSold: 3,
    });
    assert.equal(margin.marginValue, 16.36);
    assert.equal(margin.marginPercent, 34.54);
    assert.equal(r?.adsCostPerUnit, 2.97);
    assert.equal(r?.adsCostImputed, 2.69);
    assert.equal(r?.marginAfterAdsPercent, 28.86);
    assert.equal(r?.marginAfterAdsValue, 13.67);
  });

  it("LUC-02 · DIV-26: TACOS nulo com gasto — o R$ desconta o custo/un., o % não", () => {
    const margin = computeFinancialMargin(SIMPLES_100);
    const r = computeMarginAfterAds({
      marginBreakdown: margin,
      tacosPercent: null,
      adsCost: 10,
      unitsSold: 2,
    });
    assert.equal(r?.adsCostPerUnit, 5);
    assert.equal(r?.marginAfterAdsPercent, 35);
    assert.equal(r?.marginAfterAdsValue, 30);
  });
});

describe("LUC-03 · TACOS do Product Ads", () => {
  it("LUC-03 · TACOS = gasto ÷ (receita com ADS + orgânica), 2 casas", () => {
    assert.equal(computeTacosPercent(30, 400, 600), 3);
    assert.equal(computeTacosPercent(10, 200, 100), 3.33);
  });

  it("LUC-03 · gasto sem venda → TACOS indefinido (null); sem gasto e sem venda → 0", () => {
    assert.equal(computeTacosPercent(10, 0, 0), null);
    assert.equal(computeTacosPercent(0, 0, 0), 0);
  });
});

describe("LUC-04 · custo de precificação do produto", () => {
  const base = {
    unitCostNf: 11.9,
    purchaseIcmsPercent: 12,
    hasIcmsSt: false,
    purchaseCostWithSt: null,
    ipiPercent: 5,
    isMonophasic: false,
    pisCofinsPercent: 9.25,
  };

  // DIV-29: o exemplo original do usuário dizia 12,49; 11,90 × 1,05 = 12,495
  // e o código arredonda para 12,50.
  it("LUC-04 · custo NF × (1 + IPI): 11,90 + 5% = 12,50; sem crédito de ICMS/PIS/COFINS", () => {
    assert.equal(computeEffectivePricingCost(base), 12.5);
  });

  it("LUC-04 · com ICMS-ST usa o custo com ST: 11,50 × 1,10 = 12,65", () => {
    assert.equal(
      computeEffectivePricingCost({
        ...base,
        unitCostNf: 10,
        hasIcmsSt: true,
        purchaseCostWithSt: 11.5,
        ipiPercent: 10,
      }),
      12.65,
    );
  });

  it("LUC-04 · ST marcado sem custo com ST → sem custo (null)", () => {
    assert.equal(computeEffectivePricingCost({ ...base, hasIcmsSt: true }), null);
  });
});

describe("PRE-01 · preço mínimo linear para a margem-alvo", () => {
  it("PRE-01 · Cabo promo, 6% de contribuição → R$ 19,49", () => {
    const current = computeFinancialMargin(CABO_PROMO);
    const r = computeMinSalePriceForTargetMargin({
      ...CABO_PROMO,
      targetMarginPercent: 6,
      marginBasis: "contribution",
      currentContributionMarginPercent: current.marginPercent,
    });
    assert.equal(r.reason, "ok");
    assert.equal(r.minSalePrice, 19.49);
    assert.equal(r.alreadyMeetsTarget, true);
  });

  it("PRE-01 · após ADS soma o TACOS ao % variável: 50 ÷ (1 − 0,15 − 0,07 − 0,28) = 100", () => {
    const r = computeMinSalePriceForTargetMargin({
      ...SIMPLES_100,
      targetMarginPercent: 28,
      marginBasis: "afterAds",
      tacosPercent: 7,
      currentAfterAdsMarginPercent: 28,
    });
    assert.equal(r.minSalePrice, 100);
    assert.equal(r.alreadyMeetsTarget, true);
  });

  it("PRE-01 · denominador ≤ 0 → impossível", () => {
    const r = computeMinSalePriceForTargetMargin({
      ...CABO_PROMO,
      targetMarginPercent: 80,
      marginBasis: "contribution",
      currentContributionMarginPercent: 10,
    });
    assert.equal(r.reason, "impossible");
    assert.equal(r.minSalePrice, null);
  });
});

describe("PRE-09 · preço de atacado (B2B)", () => {
  it("PRE-09 · custos fixos = tarifa líquida + frete + custo + extras (sem imposto)", () => {
    assert.equal(
      computeWholesaleFixedCosts({
        mlFeeAmount: 10,
        mlFeeRebate: 2,
        shippingCost: 5,
        productCost: 50,
        extraCosts: 1,
      }),
      64,
    );
  });

  it("PRE-09 · DIV-18: preço = custos fixos + margem R$ reduzida 10/15/20%", () => {
    const levels = computeWholesalePricesForListing({
      salePrice: 100,
      mlFeeAmount: 10,
      shippingCost: 5,
      productCost: 50,
      extraCosts: 1,
      currentMarginPercent: 30,
      currentMarginValue: 30,
      reductions: [10, 15, 20],
    });
    assert.deepEqual(
      levels.map((l) => [l.targetMarginPercent, l.targetMarginValue, l.suggestedPrice, l.reason]),
      [
        [27, 27, 93, "ok"],
        [25.5, 25.5, 91.5, "ok"],
        [24, 24, 90, "ok"],
      ],
    );
  });
});
