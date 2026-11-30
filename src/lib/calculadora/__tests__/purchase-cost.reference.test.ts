/**
 * Teste de referência do núcleo financeiro: o valor esperado só muda com
 * aprovação registrada em docs/CORE_BUSINESS_RULES.md (histórico da regra).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  effectiveCostFromNf,
  maxProductCostAtPrice,
  nfFactor,
  nfUnitPriceForCost,
  type CalculatorNfBasis,
} from "@/lib/calculadora/purchase-cost";
import type { RotinaPricingInputs } from "@/lib/rotina/types";

const INPUTS: RotinaPricingInputs = {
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
};

function nf(overrides: Partial<CalculatorNfBasis> = {}): CalculatorNfBasis {
  return { kind: "nf", unitCostNf: 40, ipiPercent: 0, stFactor: null, units: 1, ...overrides };
}

describe("PRE-06 · custo máximo de compra (\"pague até\")", () => {
  it("PRE-06 · R$ 100 − taxa 12 − imposto 10 − ADS 4 − meta 6 = pague até R$ 68,00", () => {
    const costs = { mlFeeAmount: 12, shippingCost: 0 };
    assert.equal(maxProductCostAtPrice(100, costs, INPUTS, 6), 68);
    assert.equal(maxProductCostAtPrice(100, costs, INPUTS, 0), 74);
  });

  it("PRE-06 · nem com custo zero fecha → sem limite (null)", () => {
    assert.equal(maxProductCostAtPrice(100, { mlFeeAmount: 90, shippingCost: 0 }, INPUTS, 6), null);
  });

  it("PRE-06 · fator NF = proporção ST × (1 + IPI): 1,15 × 1,10 = 1,265", () => {
    const basis = nf({ stFactor: 1.15, ipiPercent: 10 });
    assert.equal(Math.round(nfFactor(basis) * 1e6) / 1e6, 1.265);
    assert.equal(effectiveCostFromNf(40, basis), 50.6);
    assert.equal(nfUnitPriceForCost(50.6, basis), 40);
  });

  it("PRE-06 · custo → preço unitário na NF, para baixo no centavo: 68 ÷ 2 un. ÷ 1,05 = 32,38", () => {
    assert.equal(nfUnitPriceForCost(68, nf({ ipiPercent: 5, units: 2 })), 32.38);
  });
});
