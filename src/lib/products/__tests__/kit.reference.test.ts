/**
 * Teste de referência do núcleo financeiro: o valor esperado só muda com
 * aprovação registrada em docs/CORE_BUSINESS_RULES.md (histórico da regra).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveKitPricing } from "@/lib/products/kit-data";

describe("LUC-05 · custo e imposto de kit", () => {
  const pricing = new Map([
    ["SKU-A", { pricingCost: 10, taxPercent: 0, extraCosts: 1 }],
    ["SKU-B", { pricingCost: 30, taxPercent: 0, extraCosts: 0 }],
  ]);
  const tax = new Map([
    ["SKU-A", 10],
    ["SKU-B", 4],
  ]);

  it("LUC-05 · custo = Σ custo × qtd; imposto = média ponderada pelo custo", () => {
    const r = resolveKitPricing(
      [
        { sku: "SKU-A", quantity: 2 },
        { sku: "SKU-B", quantity: 1 },
      ],
      pricing,
      tax,
    );
    assert.equal(r.productCost, 50);
    assert.equal(r.extraCosts, 2);
    // (20 × 10% + 30 × 4%) ÷ 50 = 6,4%
    assert.equal(r.taxRatePercent, 6.4);
    assert.deepEqual(r.missingSkus, []);
  });

  it("LUC-05 · componente sem cadastro fica de fora e é listado", () => {
    const r = resolveKitPricing(
      [
        { sku: "SKU-A", quantity: 1 },
        { sku: "SKU-X", quantity: 1 },
      ],
      pricing,
      tax,
    );
    assert.equal(r.productCost, 10);
    assert.deepEqual(r.missingSkus, ["SKU-X"]);
  });
});
