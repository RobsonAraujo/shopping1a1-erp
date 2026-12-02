import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CurvaAPayload } from "../curva-a-payload";
import { refreshCurvaA, type CurvaAClaim, type CurvaARefreshDeps } from "../curva-a-refresh";

const NOW = new Date("2026-12-02T13:00:00.000Z");

function fakeDeps(options: { claim?: CurvaAClaim; failReading?: boolean } = {}) {
  const calls = { reads: 0, releases: 0, saved: [] as CurvaAPayload[], claimedFor: "" };
  const deps: CurvaARefreshDeps = {
    claim: async ({ periodEnd }) => {
      calls.claimedFor = periodEnd;
      return options.claim ?? "claimed";
    },
    save: async (payload) => {
      calls.saved.push(payload);
    },
    release: async () => {
      calls.releases += 1;
    },
    readOrders: async (_window, onOrders, onProgress) => {
      calls.reads += 1;
      if (options.failReading) throw new Error("ml down");
      onOrders([
        {
          id: 1,
          status: "paid",
          date_closed: "2026-11-20T12:00:00.000-03:00",
          order_items: [{ quantity: 1, unit_price: 80, item: { id: "MLB1", title: "Cabo" } }],
        },
      ]);
      onProgress({ fetched: 1, total: 1 });
    },
    loadPrincipalOf: async () => (id) => id,
    loadImages: async () => new Map([["MLB1", "https://http2.mlstatic.com/a-I.jpg"]]),
  };
  return { deps, calls };
}

describe("refreshCurvaA", () => {
  it("reads the orders, reports progress and saves the result with photos", async () => {
    const { deps, calls } = fakeDeps();
    const progress: unknown[] = [];
    const result = await refreshCurvaA(deps, { now: NOW, onProgress: (p) => progress.push(p) });

    assert.deepEqual(result, { status: "updated" });
    assert.equal(calls.claimedFor, "2026-12-01");
    assert.deepEqual(progress, [{ done: 1, total: 1 }]);
    assert.equal(calls.saved[0]?.products[0]?.revenue, 80);
    assert.equal(calls.saved[0]?.products[0]?.imageUrl, "https://http2.mlstatic.com/a-I.jpg");
  });

  for (const claim of ["fresh", "busy"] as const) {
    it(`does not call Mercado Livre when the day is ${claim}`, async () => {
      const { deps, calls } = fakeDeps({ claim });
      assert.deepEqual(await refreshCurvaA(deps, { now: NOW }), { status: claim });
      assert.equal(calls.reads, 0);
      assert.equal(calls.saved.length, 0);
    });
  }

  it("releases the lock and keeps the previous result when the reading fails", async () => {
    const { deps, calls } = fakeDeps({ failReading: true });
    await assert.rejects(refreshCurvaA(deps, { now: NOW }), /ml down/);
    assert.equal(calls.releases, 1);
    assert.equal(calls.saved.length, 0);
  });
});
