import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planCatalogStatusWrite } from "@/lib/catalog-report/status/catalog-status-plan";
import type { LatestCatalogSnapshot } from "@/lib/catalog-report/catalog-competition";

const TZ = "America/Sao_Paulo";
// 15h em São Paulo.
const POLLED_AT = new Date("2026-12-22T18:00:00.000Z");
const SAME_DAY_EARLIER = new Date("2026-12-22T13:00:00.000Z");
const DAY_BEFORE = new Date("2026-12-21T18:00:00.000Z");

const ITEM = { id: "MLB100", price: 50, catalog_product_id: "MLB-PROD-ITEM" };

function latest(overrides: Partial<LatestCatalogSnapshot> = {}): LatestCatalogSnapshot {
  return {
    status: "losing",
    sellerPrice: 50,
    priceToWin: 45,
    snapshotAt: SAME_DAY_EARLIER,
    ...overrides,
  };
}

function plan(payload: Record<string, unknown>, last: LatestCatalogSnapshot | null) {
  return planCatalogStatusWrite({
    item: ITEM,
    payload,
    latest: last,
    polledAt: POLLED_AT,
    timeZone: TZ,
  });
}

describe("planCatalogStatusWrite", () => {
  it("reads status and prices from the price_to_win payload", () => {
    const write = plan(
      { status: "competing", price_to_win: 45, current_price: 50 },
      latest(),
    );
    assert.equal(write.mlItemId, "MLB100");
    assert.equal(write.status, "losing");
    assert.equal(write.priceToWin, 45);
    assert.equal(write.sellerPrice, 50);
  });

  it("records a snapshot on the first read of the listing", () => {
    const write = plan({ status: "winning", price_to_win: 50 }, null);
    assert.equal(write.recordSnapshot, true);
  });

  it("records a snapshot when the status changes", () => {
    const write = plan(
      { status: "winning", price_to_win: 50, current_price: 50 },
      latest({ status: "losing" }),
    );
    assert.equal(write.recordSnapshot, true);
  });

  it("records a snapshot when a price changes on the same day", () => {
    const write = plan(
      { status: "competing", price_to_win: 44, current_price: 50 },
      latest({ priceToWin: 45 }),
    );
    assert.equal(write.recordSnapshot, true);
  });

  it("skips the snapshot when nothing changed on the same day", () => {
    const write = plan(
      { status: "competing", price_to_win: 45, current_price: 50 },
      latest(),
    );
    assert.equal(write.recordSnapshot, false);
  });

  it("records the first snapshot of a new day even with nothing changed", () => {
    const write = plan(
      { status: "competing", price_to_win: 45, current_price: 50 },
      latest({ snapshotAt: DAY_BEFORE }),
    );
    assert.equal(write.recordSnapshot, true);
  });

  it("takes the catalog product id from the payload first, then from the item", () => {
    assert.equal(
      plan({ status: "winning", catalog_product_id: " MLB-PROD-PTW " }, null).catalogProductId,
      "MLB-PROD-PTW",
    );
    assert.equal(plan({ status: "winning" }, null).catalogProductId, "MLB-PROD-ITEM");
    assert.equal(
      planCatalogStatusWrite({
        item: { id: "MLB200" },
        payload: { status: "winning" },
        latest: null,
        polledAt: POLLED_AT,
        timeZone: TZ,
      }).catalogProductId,
      null,
    );
  });

  it("reads the winner and the boosts of the same read", () => {
    const write = plan(
      {
        status: "competing",
        price_to_win: 146,
        current_price: 174.42,
        boosts: [{ id: "same_day_shipping", status: "opportunity" }],
        winner: {
          item_id: "MLB999",
          price: 164,
          boosts: [{ id: "same_day_shipping", status: "boosted" }],
        },
      },
      null,
    );
    assert.equal(write.winnerItemId, "MLB999");
    assert.equal(write.winnerPrice, 164);
    assert.deepEqual(write.boosts, {
      own: [{ id: "same_day_shipping", status: "opportunity" }],
      winner: [{ id: "same_day_shipping", status: "boosted" }],
    });
  });

  it("leaves winner and boosts empty when the payload has none", () => {
    const write = plan({ status: "competing", price_to_win: 45 }, null);
    assert.equal(write.winnerItemId, null);
    assert.equal(write.winnerPrice, null);
    assert.equal(write.boosts, null);
  });
});
