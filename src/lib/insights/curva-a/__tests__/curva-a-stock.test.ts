import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildStockInsight, summarizeReserve, type CurvaAStockInput } from "../curva-a-stock";

// Vende 2 por dia e fatura R$ 100 por dia.
function insight(overrides: Partial<CurvaAStockInput> = {}) {
  return buildStockInsight({
    revenue: 3000,
    units: 60,
    enteredCurve: false,
    stockUnits: 50,
    unitCost: 20,
    leadTimeDays: 14,
    ...overrides,
  });
}

describe("buildStockInsight", () => {
  it("tells how long the stock lasts and how much money completes 30 days", () => {
    assert.deepEqual(insight(), { daysOfStock: 25, moneyToReserve: 200, notice: null });
  });

  it("asks for no money when the stock already covers 30 days", () => {
    assert.equal(insight({ stockUnits: 100 }).moneyToReserve, 0);
  });

  it("never turns missing stock or missing cost into zero", () => {
    assert.deepEqual(insight({ stockUnits: null }), {
      daysOfStock: null,
      moneyToReserve: null,
      notice: null,
    });
    assert.equal(insight({ unitCost: null }).moneyToReserve, null);
    assert.equal(insight({ unitCost: null }).daysOfStock, 25);
  });

  it("treats a negative balance as out of stock", () => {
    const result = insight({ stockUnits: -5 });
    assert.equal(result.moneyToReserve, 1200);
    assert.deepEqual(result.notice, { kind: "out_of_stock", lostPerDay: 100 });
  });

  it("warns when the stock does not outlast the lead time", () => {
    assert.deepEqual(insight({ stockUnits: 28 }).notice, {
      kind: "low_stock",
      daysOfStock: 14,
      leadTimeDays: 14,
    });
    assert.equal(insight({ stockUnits: 30 }).notice, null);
  });

  it("shows the stock problem before the good news", () => {
    assert.equal(insight({ enteredCurve: true }).notice?.kind, "entered_curve");
    assert.equal(insight({ enteredCurve: true, stockUnits: 0 }).notice?.kind, "out_of_stock");
  });
});

describe("summarizeReserve", () => {
  it("adds what is known and counts each product left out once", () => {
    assert.deepEqual(
      summarizeReserve([
        { stockUnits: 10, moneyToReserve: 200 },
        { stockUnits: 10, moneyToReserve: 50 },
        { stockUnits: null, moneyToReserve: null },
        { stockUnits: 5, moneyToReserve: null },
      ]),
      { total: 250, missingStock: 1, missingCost: 1 },
    );
  });

  it("has no total when nothing is known", () => {
    assert.equal(summarizeReserve([{ stockUnits: null, moneyToReserve: null }]).total, null);
  });
});
