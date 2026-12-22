import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyLevelingPricingToMap,
  applyLevelingsForOrderDate,
  computeLevelingPricingCost,
  dateRangesOverlap,
  enumerateMonthsOverlappingDateRange,
  findLevelingForSale,
  isValidDatePeriod,
  levelingScope,
  resolveLevelingCostForOrderDate,
  type DreProductCostLevelingInput,
} from "../dre-product-cost-leveling-shared";
import type { ResolvedProductPricing } from "@/lib/pricing/product-pricing";

describe("dre-product-cost-leveling helpers", () => {
  it("validates inclusive date periods", () => {
    assert.equal(isValidDatePeriod("2026-01-15", "2026-03-10"), true);
    assert.equal(isValidDatePeriod("2026-03-10", "2026-01-15"), false);
    assert.equal(isValidDatePeriod("2026-02-30", "2026-03-01"), false);
  });

  it("detects overlapping date ranges", () => {
    assert.equal(
      dateRangesOverlap(
        { startDate: "2026-01-01", endDate: "2026-01-31" },
        { startDate: "2026-01-31", endDate: "2026-02-15" },
      ),
      true,
    );
    assert.equal(
      dateRangesOverlap(
        { startDate: "2026-01-01", endDate: "2026-01-30" },
        { startDate: "2026-01-31", endDate: "2026-02-15" },
      ),
      false,
    );
  });

  it("enumerates months overlapping a date range", () => {
    assert.deepEqual(
      enumerateMonthsOverlappingDateRange("2025-12-15", "2026-02-10"),
      [
        { year: 2025, month: 12 },
        { year: 2026, month: 1 },
        { year: 2026, month: 2 },
      ],
    );
  });

  it("computes pricing cost for NF and ST+IPI", () => {
    assert.equal(
      computeLevelingPricingCost({
        hasIcmsSt: false,
        unitCostNf: 41,
        purchaseCostWithSt: null,
        ipiPercent: 0,
      }),
      41,
    );
    assert.equal(
      computeLevelingPricingCost({
        hasIcmsSt: true,
        unitCostNf: 0,
        purchaseCostWithSt: 50,
        ipiPercent: 5,
      }),
      52.5,
    );
  });

  it("resolves leveling by order date inside/outside the range", () => {
    const levelings = [
      {
        sku: "SKU-A",
        productMlItemId: "MLB1",
        startDate: "2026-01-15",
        endDate: "2026-03-10",
        pricingCost: 41,
      },
    ];
    assert.equal(
      resolveLevelingCostForOrderDate(
        levelings,
        "MLB1",
        "SKU-A",
        "2026-02-01",
        2026,
        2,
      ),
      41,
    );
    assert.equal(
      resolveLevelingCostForOrderDate(
        levelings,
        "MLB1",
        "SKU-A",
        "2026-01-10",
        2026,
        1,
      ),
      null,
    );
    assert.equal(
      resolveLevelingCostForOrderDate(levelings, "MLB1", "SKU-A", null, 2026, 2),
      41,
    );
  });

  it("keeps applying the leveling after the SKU text is resynced from the ML", () => {
    // Nivelamento gravado sob o texto antigo; `Product.sku` já foi
    // ressincronizado para "SKU-NOVO". Casar por texto perderia o
    // nivelamento em silêncio e mudaria o DRE de um mês fechado.
    const levelings = [
      {
        sku: "SKU-ANTIGO",
        productMlItemId: "MLB1",
        startDate: "2026-01-01",
        endDate: "2026-01-31",
        pricingCost: 41,
      },
    ];
    assert.equal(
      resolveLevelingCostForOrderDate(
        levelings,
        "MLB1",
        "SKU-NOVO",
        "2026-01-20",
        2026,
        1,
      ),
      41,
    );
    // Produto diferente com o mesmo texto de SKU não herda o nivelamento.
    assert.equal(
      resolveLevelingCostForOrderDate(
        levelings,
        "MLB2",
        "SKU-ANTIGO",
        "2026-01-20",
        2026,
        1,
      ),
      null,
    );
  });

  it("falls back to SKU text for legacy rows and for kit components", () => {
    const legacy = [
      {
        sku: "SKU-A",
        productMlItemId: null,
        startDate: "2026-01-01",
        endDate: "2026-01-31",
        pricingCost: 41,
      },
    ];
    // Linha anterior ao backfill de identidade: só tem texto.
    assert.equal(
      resolveLevelingCostForOrderDate(
        legacy,
        "MLB1",
        "SKU-A",
        "2026-01-20",
        2026,
        1,
      ),
      41,
    );
    // Componente de kit: chamador sem identidade, casa por texto mesmo contra
    // uma linha que tem productMlItemId.
    const withIdentity = [{ ...legacy[0], productMlItemId: "MLB1" }];
    assert.equal(
      resolveLevelingCostForOrderDate(
        withIdentity,
        null,
        "SKU-A",
        "2026-01-20",
        2026,
        1,
      ),
      41,
    );
  });

  it("finds the sale's leveling on the principal listing first, then on the listing itself", () => {
    const levelings = [
      {
        sku: "SKU-A",
        productMlItemId: "MLB-PRINCIPAL",
        startDate: "2026-01-01",
        endDate: "2026-01-31",
        pricingCost: 41,
      },
      {
        sku: "SKU-A",
        productMlItemId: "MLB-OPCAO",
        startDate: "2026-01-01",
        endDate: "2026-02-28",
        pricingCost: 50,
      },
    ];
    const sale = (orderDateYmd: string) => ({
      itemId: "MLB-OPCAO",
      principalId: "MLB-PRINCIPAL",
      sku: "SKU-A",
      orderDateYmd,
      year: Number(orderDateYmd.slice(0, 4)),
      month: Number(orderDateYmd.slice(5, 7)),
    });
    // O principal cobre o dia: vale o dele, não o da opção.
    assert.equal(findLevelingForSale(levelings, sale("2026-01-20"))?.pricingCost, 41);
    // O principal não cobre o dia: o da própria opção fica de reserva.
    assert.equal(findLevelingForSale(levelings, sale("2026-02-10"))?.pricingCost, 50);
    // Nenhum cobre: cadastro (null).
    assert.equal(findLevelingForSale(levelings, sale("2026-03-10")), null);
    // Anúncio que não é opção (principal = ele mesmo).
    assert.equal(
      findLevelingForSale(levelings, {
        ...sale("2026-01-20"),
        itemId: "MLB-PRINCIPAL",
      })?.pricingCost,
      41,
    );
  });

  it("scopes a product's levelings by identity, with text only for legacy rows", () => {
    // Dois anúncios do mesmo item podem carregar o mesmo texto de SKU. O ramo
    // por texto precisa exigir productMlItemId null, senão os nivelamentos de
    // um produto apareceriam sob o outro.
    assert.deepEqual(levelingScope("MLB1", "SKU-A"), {
      OR: [
        { productMlItemId: "MLB1" },
        { productMlItemId: null, sku: "SKU-A" },
      ],
    });
  });

  it("scopes by identity alone when the product has no SKU text", () => {
    // Sem texto conhecido, um ramo `sku: ""` casaria linhas indevidas.
    assert.deepEqual(levelingScope("MLB1", null), { productMlItemId: "MLB1" });
    assert.deepEqual(levelingScope("MLB1"), { productMlItemId: "MLB1" });
    assert.deepEqual(levelingScope("MLB1", ""), { productMlItemId: "MLB1" });
  });

  it("applies leveling for a specific order date on the pricing map", () => {
    const pricingBySku = new Map<string, ResolvedProductPricing>([
      ["SKU-A", { pricingCost: 80, taxPercent: 12, extraCosts: 1 }],
      ["SKU-B", { pricingCost: 20, taxPercent: 10, extraCosts: 0 }],
    ]);
    const { pricing, leveledSkus } = applyLevelingsForOrderDate(
      pricingBySku,
      [
        {
          sku: "SKU-A",
          productMlItemId: "MLB1",
          startDate: "2026-01-01",
          endDate: "2026-01-31",
          pricingCost: 41,
        },
      ],
      "2026-01-20",
      2026,
      1,
    );

    assert.deepEqual([...leveledSkus], ["SKU-A"]);
    assert.equal(pricing.get("SKU-A")?.pricingCost, 41);
    assert.equal(pricing.get("SKU-B")?.pricingCost, 20);
    assert.equal(pricingBySku.get("SKU-A")?.pricingCost, 80);
  });

  it("applies leveling over cadastro map only for overridden SKUs", () => {
    const pricingBySku = new Map<string, ResolvedProductPricing>([
      ["SKU-A", { pricingCost: 80, taxPercent: 12, extraCosts: 1 }],
    ]);
    applyLevelingPricingToMap(pricingBySku, new Map([["SKU-A", 41]]));
    assert.equal(pricingBySku.get("SKU-A")?.pricingCost, 41);
  });

  it("ignores the expanded product-history fields when computing pricing cost", () => {
    // Os campos extras (item 3) são só histórico — não devem mudar o custo
    // efetivo do nivelamento, que continua vindo só de custo/ICMS-ST/IPI.
    const withExtras: DreProductCostLevelingInput = {
      sku: "SKU-A",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      hasIcmsSt: false,
      unitCostNf: 41,
      purchaseCostWithSt: null,
      ipiPercent: 0,
      purchaseIcmsPercent: 18,
      extraCosts: 999,
      isMonophasic: true,
      saleIcmsPercent: 12,
      isImported: true,
      pmaPrice: 500,
    };
    assert.equal(computeLevelingPricingCost(withExtras), 41);
  });
});
