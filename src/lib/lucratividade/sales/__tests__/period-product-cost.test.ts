import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolvePeriodProductCost,
  weightedPeriodCost,
  type PeriodLeveling,
} from "../period-product-cost";

function leveling(overrides: Partial<PeriodLeveling> = {}): PeriodLeveling {
  return {
    sku: "SKU-A",
    productMlItemId: "MLB1",
    startDate: "2026-12-01",
    endDate: "2026-12-14",
    pricingCost: 10,
    extraCosts: null,
    ...overrides,
  };
}

const days = (entries: Record<string, number>) => new Map(Object.entries(entries));

function listing(
  input: Partial<Parameters<typeof resolvePeriodProductCost>[0]> = {},
) {
  return resolvePeriodProductCost({
    unitsByDay: days({ "2026-12-10": 10, "2026-12-20": 30 }),
    itemId: "MLB1",
    principalId: "MLB1",
    sku: "SKU-A",
    base: { pricingCost: 14, extraCosts: 1 },
    kit: null,
    levelings: [],
    ...input,
  });
}

describe("resolvePeriodProductCost — anúncio comum", () => {
  it("uses the current cadastro when there is no leveling", () => {
    assert.deepEqual(listing(), {
      productCost: 14,
      extraCosts: 1,
      leveledUnits: 0,
      missingUnits: 0,
    });
  });

  it("weights the leveled cost by units when the cost changed inside the period", () => {
    // 10 un. a R$ 10 (nivelamento até 14/12) + 30 un. a R$ 14 (cadastro) = R$ 13.
    const result = listing({ levelings: [leveling()] });
    assert.equal(result.productCost, 13);
    assert.equal(result.leveledUnits, 10);
    assert.equal(result.missingUnits, 0);
    // Nivelamento sem custos extras: vale o do cadastro.
    assert.equal(result.extraCosts, 1);
  });

  it("uses the leveling's extra costs when they are filled", () => {
    // 10 un. com extras R$ 3 + 30 un. com extras R$ 1 = R$ 1,50.
    const result = listing({ levelings: [leveling({ extraCosts: 3 })] });
    assert.equal(result.extraCosts, 1.5);
  });

  it("applies the principal listing's leveling to a sale option", () => {
    const result = listing({
      itemId: "MLB-OPCAO",
      principalId: "MLB1",
      levelings: [leveling()],
    });
    assert.equal(result.productCost, 13);
    assert.equal(result.leveledUnits, 10);
  });

  it("matches a legacy leveling (no listing identity) by the SKU text", () => {
    const result = listing({
      levelings: [leveling({ productMlItemId: null })],
    });
    assert.equal(result.productCost, 13);
  });

  it("does not take another product's leveling with the same SKU text", () => {
    const result = listing({
      levelings: [leveling({ productMlItemId: "MLB-OUTRO" })],
    });
    assert.equal(result.productCost, 14);
    assert.equal(result.leveledUnits, 0);
  });

  it("uses the cadastro for orders without a date", () => {
    const result = listing({
      unitsByDay: days({ "": 4 }),
      levelings: [leveling()],
    });
    assert.equal(result.productCost, 14);
    assert.equal(result.leveledUnits, 0);
  });

  it("stays without cost when some units have neither cadastro nor leveling", () => {
    const result = listing({ base: null, levelings: [leveling()] });
    assert.deepEqual(result, {
      productCost: null,
      extraCosts: null,
      leveledUnits: 10,
      missingUnits: 30,
    });
  });

  it("gets a cost from the leveling alone when it covers every sale", () => {
    const result = listing({
      base: null,
      unitsByDay: days({ "2026-12-10": 5 }),
      levelings: [leveling()],
    });
    assert.equal(result.productCost, 10);
    assert.equal(result.extraCosts, 0);
  });
});

describe("resolvePeriodProductCost — kit sem SKU próprio", () => {
  const pricingBySku = new Map([
    ["COMP-A", { pricingCost: 20, extraCosts: 0.5, taxPercent: 10 }],
    ["COMP-B", { pricingCost: 5, extraCosts: 0, taxPercent: 10 }],
  ]);

  it("levels each component by its SKU on the sale day", () => {
    const result = resolvePeriodProductCost({
      unitsByDay: days({ "2026-12-10": 1, "2026-12-20": 1 }),
      itemId: "MLB-KIT",
      principalId: "MLB-KIT",
      sku: null,
      base: null,
      kit: {
        components: [
          { sku: "COMP-A", quantity: 2 },
          { sku: "COMP-B", quantity: 1 },
        ],
        pricingBySku,
      },
      // Componente com identidade no nivelamento: o kit casa pelo texto, como no DRE.
      levelings: [leveling({ sku: "COMP-A", productMlItemId: "MLB-A", pricingCost: 16 })],
    });
    // Dia 10: 2 × 16 + 5 = 37; dia 20: 2 × 20 + 5 = 45 → média 41.
    assert.equal(result.productCost, 41);
    assert.equal(result.extraCosts, 1);
    assert.equal(result.leveledUnits, 1);
  });
});

describe("weightedPeriodCost", () => {
  it("falls back to the cadastro when the sales carry revenue but no units", () => {
    const result = weightedPeriodCost(new Map(), () => ({
      pricingCost: 7,
      extraCosts: 0,
      leveled: false,
    }));
    assert.equal(result.productCost, 7);
  });
});
