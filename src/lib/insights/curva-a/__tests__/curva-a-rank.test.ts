import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { curvaAConfig } from "@/config/curva-a";
import { curvaAPayloadSchema } from "../curva-a-payload";
import { buildCurvaAPayload, cutCurveA, revenueChangePercent } from "../curva-a-rank";
import type { CurvaAListingSales } from "../curva-a-sales";

const PERIOD = { periodStart: "2026-11-02", periodEnd: "2026-12-01" };
const self = (id: string) => id;

function sales(
  mlItemId: string,
  revenue: number,
  previousRevenue = 0,
  overrides: Partial<CurvaAListingSales> = {},
): CurvaAListingSales {
  return {
    mlItemId,
    title: `Produto ${mlItemId}`,
    sku: mlItemId,
    revenue,
    units: 1,
    previousRevenue,
    trend: [previousRevenue, revenue],
    ...overrides,
  };
}

function curveIds(...revenues: number[]): string[] {
  const rows = revenues.map((revenue, index) => ({ mlItemId: `P${index + 1}`, revenue }));
  return cutCurveA(rows, (row) => row.revenue).map((row) => row.mlItemId);
}

describe("cutCurveA", () => {
  it("stops as soon as 80% of the revenue is covered", () => {
    assert.deepEqual(curveIds(50, 30, 20), ["P1", "P2"]);
  });

  it("includes the product that crosses the 80% line", () => {
    assert.deepEqual(curveIds(50, 29, 21), ["P1", "P2", "P3"]);
  });

  it("keeps one product when it alone passes 80%", () => {
    assert.deepEqual(curveIds(90, 10), ["P1"]);
  });

  it("does not pull an extra product because of decimal rounding", () => {
    assert.deepEqual(curveIds(...new Array<number>(10).fill(0.1)).length, 8);
  });

  it("breaks ties by listing id, so the order never flips between readings", () => {
    const rows = ["B", "A"].map((mlItemId) => ({ mlItemId, revenue: 10 }));
    assert.deepEqual(
      cutCurveA(rows, (row) => row.revenue).map((row) => row.mlItemId),
      ["A", "B"],
    );
  });

  it("is empty without sales", () => {
    assert.deepEqual(curveIds(0, 0), []);
  });
});

describe("buildCurvaAPayload", () => {
  it("adds the sale options of one product and shows the one that sells most", () => {
    const payload = buildCurvaAPayload(
      [sales("MLB1", 30, 10), sales("MLB2", 60, 5), sales("MLB3", 10)],
      PERIOD,
      (id) => (id === "MLB2" ? "MLB1" : id),
    );
    const [first] = payload.products;
    assert.equal(payload.curveCount, 1);
    assert.equal(payload.sellingCount, 2);
    assert.equal(first?.mlItemId, "MLB2");
    assert.equal(first?.revenue, 90);
    assert.equal(first?.previousRevenue, 15);
    assert.equal(first?.units, 2);
    assert.equal(first?.sharePercent, 90);
    assert.deepEqual(first?.trend, [15, 90]);
    assert.deepEqual([...(first?.lookupIds ?? [])].sort(), ["MLB1", "MLB2"]);
  });

  it("says who entered and who left the curve", () => {
    const payload = buildCurvaAPayload(
      [sales("SOBE", 90, 5), sales("CAI", 10, 95)],
      PERIOD,
      self,
    );
    assert.deepEqual(payload.products.map((p) => [p.mlItemId, p.enteredCurve]), [["SOBE", true]]);
    assert.deepEqual(payload.leftCurve.map((p) => p.mlItemId), ["CAI"]);
  });

  it("does not call everything new when there is no previous period", () => {
    const payload = buildCurvaAPayload([sales("A", 100)], PERIOD, self);
    assert.equal(payload.hasPrevious, false);
    assert.equal(payload.products[0]?.enteredCurve, false);
  });

  it("caps the stored products but keeps the real count and revenue", () => {
    const total = curvaAConfig.maxProducts * 2;
    const payload = buildCurvaAPayload(
      Array.from({ length: total }, (_, index) => sales(`P${index}`, 10)),
      PERIOD,
      self,
    );
    assert.equal(payload.products.length, curvaAConfig.maxProducts);
    assert.equal(payload.curveCount, total * 0.8);
    assert.equal(payload.curveRevenue, total * 8);
  });

  it("builds a valid empty result without sales", () => {
    const payload = buildCurvaAPayload([], PERIOD, self);
    assert.equal(payload.totalRevenue, 0);
    assert.deepEqual(payload.products, []);
    assert.ok(curvaAPayloadSchema.safeParse(payload).success);
  });
});

describe("revenueChangePercent", () => {
  it("compares with the previous period", () => {
    assert.equal(revenueChangePercent(132, 100), 32);
    assert.equal(revenueChangePercent(0, 100), -100);
  });

  it("has no answer without previous sales", () => {
    assert.equal(revenueChangePercent(100, 0), null);
  });
});
