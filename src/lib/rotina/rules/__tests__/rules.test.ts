import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  effectiveMinMarginPercent,
  effectiveTacosTargetPercent,
  evaluateCatalogRules,
  evaluateRefreshRules,
  marginForRules,
} from "@/lib/rotina/rules/rules";
import type { PromotionWindow } from "@/lib/mercadolibre/prices/promotion-coverage";
import {
  NOW,
  TZ,
  catalogLive,
  competition,
  listing,
  settings,
  winningWithRoom,
} from "@/lib/rotina/__tests__/fixtures";

function rules(
  overrides: Parameters<typeof listing>[0] = {},
  ctx: Partial<Parameters<typeof evaluateRefreshRules>[1]> = {},
) {
  return evaluateRefreshRules(listing(overrides), {
    settings: settings(),
    target: null,
    now: NOW,
    timeZone: TZ,
    ...ctx,
  });
}

describe("effective targets", () => {
  it("uses the listing override before the segment default", () => {
    const s = settings({ ownMinMarginPercent: 2, catalogMinMarginPercent: 5 });
    assert.equal(effectiveMinMarginPercent(false, s), 2);
    assert.equal(effectiveMinMarginPercent(true, s), 5);
    assert.equal(
      effectiveMinMarginPercent(true, s, { minMarginPercent: 8, tacosTargetPercent: null }),
      8,
    );
    assert.equal(
      effectiveMinMarginPercent(false, s, { minMarginPercent: 0, tacosTargetPercent: null }),
      0,
      "zero is a real override, not 'unset'",
    );
    assert.equal(effectiveTacosTargetPercent(s), 10);
    assert.equal(
      effectiveTacosTargetPercent(s, { minMarginPercent: null, tacosTargetPercent: 6 }),
      6,
    );
  });
});

describe("evaluateRefreshRules — promoções", () => {
  it("flags a missing promotion only when the price lookup worked", () => {
    assert.ok(rules({ hasPromotion: false }).includes("promo_missing"));
    assert.ok(
      !rules({ hasPromotion: false, promotionKnown: false }).includes("promo_missing"),
      "a failed lookup is not 'no promotion'",
    );
  });

  it("flags a promotion ending within the configured days", () => {
    assert.ok(rules({ promotionEndsAt: "2026-11-12T03:00:00.000Z" }).includes("promo_expiring"));
    assert.ok(!rules({ promotionEndsAt: "2026-11-20T03:00:00.000Z" }).includes("promo_expiring"));
    assert.ok(
      rules(
        { promotionEndsAt: "2026-11-20T03:00:00.000Z" },
        { settings: settings({ promotionExpiringSoonDays: 10 }) },
      ).includes("promo_expiring"),
    );
  });

  it("doesn't flag a promotion that a scheduled one continues", () => {
    // NOW é 10/11 ao meio-dia em SP; a ativa acaba 11/11 23:59.
    const endsSoon = "2026-11-12T02:59:00.000Z";
    const windows = (start: string, end = "2026-11-30T02:59:00.000Z"): PromotionWindow[] => [
      {
        status: "started",
        name: "Oferta",
        type: "PRICE_DISCOUNT",
        startsAt: "2026-11-01T03:00:00.000Z",
        endsAt: endsSoon,
      },
      { status: "pending", name: "Black", type: "DEAL", startsAt: start, endsAt: end },
    ];
    const expiring = (promotionWindows: PromotionWindow[] | null) =>
      rules({ promotionEndsAt: endsSoon, promotionWindows }).includes("promo_expiring");

    assert.equal(expiring(null), true, "without the windows it's today's behavior");
    assert.equal(expiring(windows("2026-11-12T03:00:00.000Z")), false, "starts the next day");
    assert.equal(expiring(windows("2026-11-16T03:00:00.000Z")), true, "gap of 4 days");
    assert.equal(
      expiring(windows("2026-11-12T03:00:00.000Z", "2026-11-13T02:59:00.000Z")),
      true,
      "the scheduled one also ends inside the window",
    );
  });

  it("never flags catalog or paused listings for promotions", () => {
    assert.ok(!rules({ catalogListing: true, hasPromotion: false }).includes("promo_missing"));
    assert.deepEqual(rules({ mlStatus: "paused", hasPromotion: false }), []);
  });
});

describe("evaluateRefreshRules — ADS", () => {
  it("flags idle, paused and missing ads, but only when the ads API answered", () => {
    assert.ok(rules({ adsStatus: "idle" }).includes("ads_missing"));
    assert.ok(rules({ adsStatus: "paused" }).includes("ads_missing"));
    assert.ok(rules({ adsStatus: null }).includes("ads_missing"));
    assert.ok(!rules({ adsStatus: null, adsAvailable: false }).includes("ads_missing"));
  });

  it("flags TACOS above the target, and spend without sales", () => {
    assert.ok(rules({ tacosPercent: 12 }).includes("tacos_above"));
    assert.ok(!rules({ tacosPercent: 9 }).includes("tacos_above"));
    assert.ok(rules({ tacosPercent: null, adsCost: 40 }).includes("tacos_above"));
    assert.ok(
      !rules(
        { tacosPercent: 12 },
        { target: { minMarginPercent: null, tacosTargetPercent: 15 } },
      ).includes("tacos_above"),
    );
  });
});

describe("evaluateRefreshRules — margem e PMA", () => {
  it("decides by the margin after ADS", () => {
    assert.ok(rules({ marginPercent: 5, marginAfterAdsPercent: 1 }).includes("margin_below_min"));
    assert.ok(!rules({ marginPercent: 5, marginAfterAdsPercent: 3 }).includes("margin_below_min"));
  });

  it("falls back to MC when ADS cannot be discounted", () => {
    const unavailable = marginForRules(
      listing({ adsAvailable: false, marginPercent: 1.5, marginAfterAdsPercent: null }),
    );
    assert.equal(unavailable.basis, "contribution");
    assert.equal(unavailable.fallback, "ads_unavailable");
    assert.equal(unavailable.percent, 1.5);

    const spendWithoutSales = marginForRules(
      listing({ tacosPercent: null, adsCost: 30, marginPercent: 9, marginAfterAdsPercent: 9 }),
    );
    assert.equal(spendWithoutSales.fallback, "spend_without_sales");
  });

  it("ignores listings without cost (they go to 'faltam dados')", () => {
    assert.ok(
      !rules({ exclusionReason: "missing_cost", marginAfterAdsPercent: -40 }).includes(
        "margin_below_min",
      ),
    );
  });

  it("uses the catalog minimum for catalog listings", () => {
    const s = settings({ catalogMinMarginPercent: 5 });
    assert.ok(
      rules({ catalogListing: true, marginAfterAdsPercent: 4 }, { settings: s }).includes(
        "margin_below_min",
      ),
    );
  });

  it("flags price below the PMA", () => {
    assert.ok(rules({ pmaPrice: 110 }).includes("below_pma"));
    assert.ok(!rules({ pmaPrice: 100 }).includes("below_pma"));
  });

  it("drops disabled rules", () => {
    const hits = rules(
      { hasPromotion: false, adsStatus: "idle" },
      { settings: settings({ disabledRules: ["promo_missing"] }) },
    );
    assert.ok(!hits.includes("promo_missing"));
    assert.ok(hits.includes("ads_missing"));
  });
});

describe("evaluateCatalogRules", () => {
  const ctx = { now: NOW };

  it("maps live catalog status to rules, only for active listings", () => {
    assert.deepEqual(evaluateCatalogRules(catalogLive(), settings(), ctx), ["catalog_losing"]);
    assert.deepEqual(
      evaluateCatalogRules(catalogLive({ status: "shared" }), settings(), ctx),
      ["catalog_shared"],
    );
    assert.deepEqual(
      evaluateCatalogRules(catalogLive({ status: "winning" }), settings(), ctx),
      [],
    );
    assert.deepEqual(
      evaluateCatalogRules(catalogLive({ mlStatus: "paused" }), settings(), ctx),
      [],
    );
    assert.deepEqual(evaluateCatalogRules(null, settings(), ctx), []);
  });

  it("raise: winning with a cheaper-than-ceiling gap becomes a task", () => {
    assert.deepEqual(evaluateCatalogRules(winningWithRoom(), settings(), ctx), [
      "catalog_raise_price",
    ]);
  });

  it("raise: not when the gain is below the minimum, stale, or disabled", () => {
    // Mais barato a R$ 41: teto 39,77 < hoje.
    const tight = winningWithRoom({
      competition: competition({
        top: [{ itemId: "C", sellerId: "1", price: 41, logisticType: null, freeShipping: null }],
      }),
    });
    assert.deepEqual(evaluateCatalogRules(tight, settings(), ctx), []);
    assert.deepEqual(
      evaluateCatalogRules(winningWithRoom(), settings({ catalogRaiseMinPercent: 20 }), ctx),
      [],
    );
    const stale = winningWithRoom({
      competition: competition({ fetchedAt: "2026-11-10T08:00:00.000Z" }),
    });
    assert.deepEqual(evaluateCatalogRules(stale, settings(), ctx), []);
    assert.deepEqual(
      evaluateCatalogRules(
        winningWithRoom(),
        settings({ disabledRules: ["catalog_raise_price"] }),
        ctx,
      ),
      [],
    );
  });

  it("raise: never for losing or shared, even with competition data", () => {
    assert.deepEqual(
      evaluateCatalogRules(winningWithRoom({ status: "shared" }), settings(), ctx),
      ["catalog_shared"],
    );
  });
});
