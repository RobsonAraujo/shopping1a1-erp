import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { revenueChangePercent } from "../closed-periods";

describe("revenueChangePercent", () => {
  it("compares with the previous period", () => {
    assert.equal(revenueChangePercent(132, 100), 32);
    assert.equal(revenueChangePercent(0, 100), -100);
  });

  it("has no answer without previous sales", () => {
    assert.equal(revenueChangePercent(100, 0), null);
  });
});
