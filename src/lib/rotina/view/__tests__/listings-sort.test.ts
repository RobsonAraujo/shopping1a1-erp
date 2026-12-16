import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { listingImpact, rotinaListingSortValue } from "@/lib/rotina/view/listings-sort";
import { buildRotinaView } from "@/lib/rotina/view/view";
import {
  NOW,
  TZ,
  catalogLive,
  listing,
  settings,
} from "@/lib/rotina/__tests__/fixtures";

function rowsOf(
  health: Parameters<typeof listing>[0][],
  live = [] as ReturnType<typeof catalogLive>[],
) {
  const rows = buildRotinaView({
    now: NOW,
    timeZone: TZ,
    settings: settings(),
    health: health.map((overrides) => listing(overrides)),
    catalogLive: live,
    targets: new Map(),
    states: [],
    lastRun: null,
    lastCompleteRunAt: "2026-11-10T09:00:00.000Z",
  }).listings;
  return new Map(rows.map((row) => [row.mlItemId, row]));
}

function rowOf(rows: ReturnType<typeof rowsOf>, mlItemId: string) {
  const row = rows.get(mlItemId);
  assert.ok(row, `falta a linha ${mlItemId}`);
  return row;
}

describe("rotinaListingSortValue", () => {
  it("ranks the catalog status so the first click puts losing first", () => {
    const rows = rowsOf(
      [
        { mlItemId: "CAT1", catalogListing: true },
        { mlItemId: "CAT2", catalogListing: true },
        { mlItemId: "CAT3", catalogListing: true },
        { mlItemId: "OWN1" },
      ],
      [
        catalogLive({ mlItemId: "CAT1", status: "winning" }),
        catalogLive({ mlItemId: "CAT2", status: "losing" }),
        catalogLive({ mlItemId: "CAT3", status: "shared" }),
      ],
    );
    const rank = (id: string) => rotinaListingSortValue(rowOf(rows, id), "catalog");
    assert.ok((rank("CAT2") ?? 0) > (rank("CAT3") ?? 0));
    assert.ok((rank("CAT3") ?? 0) > (rank("CAT1") ?? 0));
    assert.equal(rank("OWN1"), null, "fora do catálogo não tem valor (vai para o fim)");
  });

  it("sorts ADS by the 7-day TACOS only when ADS is active", () => {
    const rows = rowsOf([
      { mlItemId: "OWN1", adsStatus: "active", tacosPercent: 12 },
      { mlItemId: "OWN2", adsStatus: "paused", tacosPercent: 4 },
      { mlItemId: "OWN3", adsStatus: null, tacosPercent: 0 },
    ]);
    assert.equal(rotinaListingSortValue(rowOf(rows, "OWN1"), "ads"), 12);
    assert.equal(rotinaListingSortValue(rowOf(rows, "OWN2"), "ads"), null);
    assert.equal(rotinaListingSortValue(rowOf(rows, "OWN3"), "ads"), null);
  });

  it("leaves a missing margin or minimum without value", () => {
    const rows = rowsOf([
      {
        mlItemId: "OWN1",
        marginPercent: null,
        marginAfterAdsPercent: null,
        floorMcPrice: null,
        floorAfterAdsPrice: null,
        floorReason: "missing_product_cost",
      },
    ]);
    const row = rowOf(rows, "OWN1");
    assert.equal(rotinaListingSortValue(row, "mc"), null);
    assert.equal(rotinaListingSortValue(row, "afterAds"), null);
    assert.equal(rotinaListingSortValue(row, "floor"), null);
    assert.equal(rotinaListingSortValue(row, "maxDiscount"), null);
  });

  it("uses revenue per day as the default order", () => {
    const rows = rowsOf([{ mlItemId: "OWN1", unitsPerDay: 2, salePrice: 50 }]);
    const row = rowOf(rows, "OWN1");
    assert.equal(rotinaListingSortValue(row, "impact"), 100);
    assert.equal(listingImpact({ unitsPerDay: null, salePrice: 50 }), 0);
  });
});
