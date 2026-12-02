import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeFinancialMargin, computeMarginAfterAds } from "@/lib/pricing/financial-margin";
import { buildSaleSplit } from "../sale-split";

function row(options: { taxRatePercent?: number; productCost?: number; ads?: boolean } = {}) {
  const breakdown = computeFinancialMargin({
    salePrice: 100,
    mlFeeAmount: 12,
    mlFeeRebate: 2,
    shippingCost: 8,
    productCost: options.productCost ?? 50,
    extraCosts: 0,
    taxRatePercent: options.taxRatePercent ?? 10,
  });
  const afterAds = computeMarginAfterAds({
    marginBreakdown: breakdown,
    tacosPercent: 5,
    adsCost: 50,
    unitsSold: 10,
  });
  assert.ok(afterAds);
  return options.ads === false
    ? { breakdown, adsMetricsAvailable: false, marginAfterAdsValue: null }
    : {
        breakdown: { ...breakdown, lines: afterAds.extendedLines },
        adsMetricsAvailable: true,
        marginAfterAdsValue: afterAds.marginAfterAdsValue,
      };
}

describe("buildSaleSplit", () => {
  it("splits the price into costs and what is left, and everything adds up", () => {
    const split = buildSaleSplit(row());
    assert.ok(split);
    assert.deepEqual(
      split.parts.map((part) => [part.key, part.value]),
      [
        ["productCost", 50],
        ["mlFee", 10],
        ["shipping", 8],
        ["tax", 10],
        ["ads", 5],
      ],
    );
    assert.equal(split.leftover, 17);
    assert.equal(split.leftoverPercent, 17);
    const total = split.parts.reduce((sum, part) => sum + part.value, split.leftover);
    assert.equal(total, split.salePrice);
  });

  it("stops before ADS when Product Ads did not answer", () => {
    const split = buildSaleSplit(row({ ads: false }));
    assert.equal(split?.includesAds, false);
    assert.equal(split?.leftover, 22);
    assert.equal(split?.parts.some((part) => part.key === "ads"), false);
  });

  it("keeps a negative tax as a credit (ICMS-ST refund)", () => {
    const split = buildSaleSplit(row({ taxRatePercent: -2 }));
    assert.equal(split?.parts.find((part) => part.key === "tax")?.value, -2);
    assert.equal(split?.leftover, 29);
  });

  it("shows a loss as a negative leftover", () => {
    assert.equal(buildSaleSplit(row({ productCost: 80 }))?.leftover, -13);
  });

  it("has nothing to split without a breakdown", () => {
    assert.equal(
      buildSaleSplit({ breakdown: null, adsMetricsAvailable: true, marginAfterAdsValue: null }),
      null,
    );
  });
});
