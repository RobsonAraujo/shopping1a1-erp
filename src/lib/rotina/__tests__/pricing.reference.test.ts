/**
 * Teste de referência do núcleo financeiro: o valor esperado só muda com
 * aprovação registrada em docs/CORE_BUSINESS_RULES.md (histórico da regra).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rotinaConfig } from "@/config/rotina";
import { belowPmaBy } from "@/lib/pricing/pma";
import { catalogRaiseQualifies, estimateCatalogRaise } from "@/lib/rotina/catalog-raise";
import { buildFloorView, catalogVerdict } from "@/lib/rotina/floor-view";
import { computeFloorsWithQuotes, type FloorSeed } from "@/lib/rotina/floors";
import { effectiveMinMarginPercent, marginForRules } from "@/lib/rotina/rules";
import { simulateMarginAtPrice } from "@/lib/rotina/simulate-margin";
import type { RotinaPricingInputs } from "@/lib/rotina/types";
import { NOW, competition } from "./fixtures";

function inputs(overrides: Partial<RotinaPricingInputs> = {}): RotinaPricingInputs {
  return {
    productCost: 50,
    extraCosts: 0,
    taxRatePercent: 10,
    mlFeeRebate: null,
    listingTypeId: "gold_special",
    listingTypeLabel: "Clássico",
    adsMetricsAvailable: true,
    tacosPercent: 4,
    adsCost: 8,
    adsUnitsSold: 2,
    ...overrides,
  };
}

/** Taxa = % do preço, frete zero (um segmento só). */
function quotesAt(feeRate: number) {
  return {
    quote: async (price: number) => ({
      mlFeeAmount: Math.round(price * feeRate * 100) / 100,
      shippingCost: 0,
    }),
    shippingAt: async () => 0,
    calls: () => 0,
  };
}

function seed(feeRate: number, overrides: Partial<RotinaPricingInputs> = {}): FloorSeed {
  const fee = 100 * feeRate;
  return {
    salePrice: 100,
    mlFeeAmount: fee,
    shippingCost: 0,
    inputs: inputs({
      productCost: 40,
      adsMetricsAvailable: false,
      tacosPercent: null,
      adsCost: null,
      adsUnitsSold: null,
      ...overrides,
    }),
    currentContributionMarginPercent: 100 - fee - 40 - 10,
    currentAfterAdsMarginPercent: null,
  };
}

const FLOOR_LISTING = {
  salePrice: 70,
  regularPrice: 80,
  floorTargetPercent: 10,
  floorMcPrice: 58.82,
  floorAfterAdsPrice: 63.49,
  floorReason: "ok",
  floorRefined: true,
  floorBands: [] as { from: number; to: number }[],
  pmaPrice: null as number | null,
  adsAvailable: true,
  tacosPercent: 5 as number | null,
  adsCost: 50 as number | null,
};

describe("PRE-05 · simulador de preço (Ações do dia e Calculadora)", () => {
  it("PRE-05 · R$ 100, taxa 12, imposto 10%, custo 50: MC 28%, após ADS 24% (decide)", () => {
    const r = simulateMarginAtPrice(100, { mlFeeAmount: 12, shippingCost: 0 }, inputs(), 6);
    assert.equal(r.marginValue, 28);
    assert.equal(r.marginPercent, 28);
    assert.equal(r.marginAfterAdsPercent, 24);
    assert.equal(r.marginAfterAdsValue, 24);
    assert.equal(r.decidingBasis, "afterAds");
    assert.equal(r.meetsTarget, true);
  });

  it("PRE-05 · gasto de ADS sem venda: decide pela MC, sem margem após ADS", () => {
    const r = simulateMarginAtPrice(
      100,
      { mlFeeAmount: 12, shippingCost: 0 },
      inputs({ tacosPercent: null, adsCost: 8 }),
      30,
    );
    assert.equal(r.decidingBasis, "contribution");
    assert.equal(r.marginAfterAdsPercent, null);
    assert.equal(r.meetsTarget, false);
  });

  it("PRE-05 · preço sem cotação do ML: sem veredito", () => {
    const r = simulateMarginAtPrice(100, null, inputs(), 6);
    assert.equal(r.quoted, false);
    assert.equal(r.meetsTarget, null);
  });
});

describe("PRE-03 · preço mínimo com cotação (pisos)", () => {
  it("PRE-03 · meta 10%: Clássico 12% e Premium 17% de taxa", async () => {
    const classic = await computeFloorsWithQuotes(seed(0.12), 10, quotesAt(0.12));
    const premium = await computeFloorsWithQuotes(
      seed(0.17, { listingTypeId: "gold_pro", listingTypeLabel: "Premium" }),
      10,
      quotesAt(0.17),
    );
    // Fórmula: 40 ÷ (1 − 0,12 − 0,10 − 0,10) ≈ 58,82 e 40 ÷ 0,63 ≈ 63,49.
    // A busca para em 10 iterações: o mínimo fica alguns centavos acima da
    // fórmula (58,87 e 63,50), sempre do lado em que a meta fecha.
    assert.equal(classic.reason, "ok");
    assert.equal(classic.mcPrice, 58.87);
    assert.equal(premium.mcPrice, 63.5);
    assert.equal(premium.afterAdsPrice, null);
  });

  it("PRE-03 · após ADS soma o TACOS: 40 ÷ (1 − 0,17 − 0,10 − 0,10 − 0,05) ≈ 68,97 → busca 69,01", async () => {
    const premium = await computeFloorsWithQuotes(
      seed(0.17, { adsMetricsAvailable: true, tacosPercent: 5, adsCost: 50, adsUnitsSold: 10 }),
      10,
      quotesAt(0.17),
    );
    assert.equal(premium.afterAdsPrice, 69.01);
  });
});

describe("PRE-04 · piso efetivo, PMA e desconto máximo", () => {
  it("PRE-04 · piso = mínimo após ADS; desconto máx. = ⌊(1 − 63,49 ÷ 80) × 100⌋ = 20%", () => {
    const v = buildFloorView(FLOOR_LISTING, 10);
    assert.equal(v.marginFloor, 63.49);
    assert.equal(v.effectivePrice, 63.49);
    assert.equal(v.boundBy, "margin");
    assert.equal(v.maxDiscountPercent, 20);
  });

  it("PRE-04 · PMA acima da margem manda: piso 70, desconto 12%", () => {
    const v = buildFloorView({ ...FLOOR_LISTING, pmaPrice: 70 }, 10);
    assert.equal(v.effectivePrice, 70);
    assert.equal(v.boundBy, "pma");
    assert.equal(v.maxDiscountPercent, 12);
  });

  it("PRE-04 · PMA dentro de faixa proibida: piso vai para o fim da faixa + 0,01", () => {
    const v = buildFloorView(
      { ...FLOOR_LISTING, pmaPrice: 70, floorBands: [{ from: 65, to: 79.99 }] },
      10,
    );
    assert.equal(v.effectivePrice, 80);
    assert.equal(v.boundBy, "margin");
    assert.equal(v.maxDiscountPercent, 0);
  });

  it("PRE-04 · abaixo do PMA com tolerância de meio centavo", () => {
    assert.equal(belowPmaBy(69.99, 70), 0.01);
    assert.equal(belowPmaBy(69.996, 70), null);
    assert.equal(belowPmaBy(50, null), null);
  });

  it("PRE-04 · catálogo: ganha no preço p/ ganhar ou logo abaixo da faixa proibida", () => {
    const floor = buildFloorView({ ...FLOOR_LISTING, floorBands: [{ from: 79, to: 85 }] }, 10);
    assert.deepEqual(catalogVerdict(floor, 60), { kind: "cannot_win", shortfall: 3.49 });
    assert.deepEqual(catalogVerdict(floor, 70), {
      kind: "can_win",
      suggestedPrice: 70,
      slack: 6.51,
      belowBand: false,
    });
    assert.deepEqual(catalogVerdict(floor, 80), {
      kind: "can_win",
      suggestedPrice: 78.99,
      slack: 15.5,
      belowBand: true,
    });
  });
});

describe("PRE-07 · regras das Ações do dia", () => {
  it("PRE-07 · metas padrão: margem mínima 2% (após ADS), TACOS 10%, folga 3%, alta mín. 2%", () => {
    assert.equal(rotinaConfig.ownMinMarginPercent, 2);
    assert.equal(rotinaConfig.catalogMinMarginPercent, 2);
    assert.equal(rotinaConfig.ownTacosTargetPercent, 10);
    assert.equal(rotinaConfig.catalogRaiseCushionPercent, 3);
    assert.equal(rotinaConfig.catalogRaiseMinPercent, 2);
  });

  it("PRE-07 · meta do anúncio vence a do segmento (próprio × catálogo)", () => {
    const settings = { ownMinMarginPercent: 2, catalogMinMarginPercent: 3 };
    assert.equal(effectiveMinMarginPercent(false, settings, null), 2);
    assert.equal(effectiveMinMarginPercent(true, settings, null), 3);
    assert.equal(
      effectiveMinMarginPercent(true, settings, { minMarginPercent: 5, tacosTargetPercent: null }),
      5,
    );
  });

  it("PRE-07 · margem que decide: após ADS; MC quando o ADS não serve", () => {
    const base = {
      exclusionReason: null,
      marginPercent: 12,
      marginAfterAdsPercent: 7,
      adsAvailable: true,
      tacosPercent: 5 as number | null,
      adsCost: 50 as number | null,
    };
    assert.deepEqual(marginForRules(base), { percent: 7, basis: "afterAds", fallback: null });
    assert.deepEqual(marginForRules({ ...base, adsAvailable: false }), {
      percent: 12,
      basis: "contribution",
      fallback: "ads_unavailable",
    });
    assert.deepEqual(marginForRules({ ...base, tacosPercent: null }), {
      percent: 12,
      basis: "contribution",
      fallback: "spend_without_sales",
    });
    assert.deepEqual(marginForRules({ ...base, exclusionReason: "missing_cost" }), {
      percent: null,
      basis: "contribution",
      fallback: null,
    });
  });
});

describe("PRE-08 · subir preço no catálogo", () => {
  const HOURS = 60 * 60 * 1000;
  const estimate = (bands?: { from: number; to: number }[]) =>
    estimateCatalogRaise({
      status: "winning",
      sellerPrice: 40,
      competition: competition(),
      now: NOW,
      cushionPercent: 3,
      maxAgeMs: 3 * HOURS,
      bands,
    });

  it("PRE-08 · teto = mais barato × (1 − 3%) no centavo para baixo: 45 → 43,65 (+9,13%)", () => {
    const r = estimate();
    assert.equal(r?.winCeiling, 43.65);
    assert.equal(r?.shareCeiling, 45);
    assert.equal(r?.gainPerUnit, 3.65);
    assert.equal(r?.gainPercent, 9.13);
    assert.equal(catalogRaiseQualifies(r, 2), true);
    assert.equal(catalogRaiseQualifies(r, 10), false);
  });

  it("PRE-08 · teto numa faixa proibida fica logo abaixo dela", () => {
    const r = estimate([{ from: 43, to: 47 }]);
    assert.equal(r?.winCeiling, 42.99);
    assert.equal(r?.belowBand, true);
  });
});
