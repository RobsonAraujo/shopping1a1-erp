import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { useStockCountAutosave } from "@/components/stock/counts/use-stock-count-autosave";
import type { StockCountDetail, StockCountDetailLine } from "@/lib/stock/counts/stock-counts";
import { act, renderHook, waitFor } from "@/test-setup/render";

const originalFetch = globalThis.fetch;
let unmount: (() => void) | null = null;
afterEach(() => {
  unmount?.();
  unmount = null;
  globalThis.fetch = originalFetch;
});

function line(stockItemId: string, countedQty: number | null, countedAt: string | null): StockCountDetailLine {
  return {
    stockItemId,
    position: 1,
    title: `Produto ${stockItemId}`,
    sku: null,
    supplierName: "Fornecedor A",
    expectedOwnQty: 12,
    pendingShipmentQty: 0,
    countedQty,
    countedAt,
    inTransitQty: null,
    note: null,
    unitCost: null,
    adjustmentQty: null,
    expectedAtCountQty: null,
    salesSinceOpening: 0,
    changedSinceOpening: false,
    depositNow: null,
  };
}

const COUNT: StockCountDetail = {
  id: "count-1",
  status: "counting",
  referenceAt: "2026-12-01T12:00:00.000Z",
  approvedAt: null,
  supplierName: null,
  blind: false,
  lines: [line("a", null, null), line("b", 12, "2026-12-01T17:32:00.000Z")],
};

type SentLine = { stockItemId: string; countedQty: number | null };

/** `fetch` falso: guarda cada gravação e responde quando o teste mandar. */
function fakeFetch() {
  const calls: { lines: SentLine[]; respond: (countedAt: Record<string, string | null>) => void }[] = [];
  globalThis.fetch = ((_url: string, init?: RequestInit) =>
    new Promise<Response>((resolve) => {
      const body = JSON.parse(String(init?.body)) as { lines: SentLine[] };
      calls.push({
        lines: body.lines,
        respond: (countedAt) => resolve(new Response(JSON.stringify({ ok: true, countedAt }), { status: 200 })),
      });
    })) as typeof fetch;
  return calls;
}

function render() {
  const view = renderHook(() => useStockCountAutosave(COUNT));
  unmount = view.unmount;
  return view.result;
}

describe("useStockCountAutosave", () => {
  it("Enter saves right away instead of waiting for the typing pause", async () => {
    const calls = fakeFetch();
    const result = render();
    act(() => result.current.edit("a", { counted: "7" }));
    assert.equal(result.current.lineSaveState("a"), "saving");
    act(() => result.current.saveNow());
    // A pausa é 1,2 s; o waitFor desiste em 1 s.
    await waitFor(() => assert.equal(calls.length, 1));
    assert.deepEqual(
      calls[0].lines.map((l) => [l.stockItemId, l.countedQty]),
      [["a", 7]],
    );
    await act(async () => calls[0].respond({ a: "2026-12-01T18:00:00.000Z" }));
    await waitFor(() => assert.equal(result.current.lineSaveState("a"), "saved"));
    assert.equal(result.current.countedAt.a, "2026-12-01T18:00:00.000Z");
  });

  it("keeps a line pending when it changes while it is being saved", async () => {
    const calls = fakeFetch();
    const result = render();
    act(() => result.current.edit("a", { counted: "1" }));
    act(() => result.current.saveNow());
    await waitFor(() => assert.equal(calls.length, 1));
    // A pessoa continua digitando enquanto a primeira gravação viaja.
    act(() => result.current.edit("a", { counted: "12" }));
    await act(async () => calls[0].respond({ a: "2026-12-01T18:00:00.000Z" }));
    assert.equal(result.current.lineSaveState("a"), "saving");
    act(() => result.current.saveNow());
    await waitFor(() => assert.equal(calls.length, 2));
    assert.equal(calls[1].lines[0].countedQty, 12);
  });

  it("Recontar erases the count and its time on the server right away", async () => {
    const calls = fakeFetch();
    const result = render();
    let recounted: Promise<boolean> = Promise.resolve(false);
    act(() => {
      recounted = result.current.recount("b");
    });
    await waitFor(() => assert.equal(calls.length, 1));
    assert.deepEqual(calls[0].lines, [{ stockItemId: "b", countedQty: null, inTransitQty: null, note: null }]);
    // O campo só limpa depois que o servidor confirmou.
    assert.equal(result.current.draft.b.counted, "12");
    await act(async () => {
      calls[0].respond({ b: null });
      assert.equal(await recounted, true);
    });
    assert.equal(result.current.draft.b.counted, "");
    assert.equal(result.current.countedAt.b, null);
  });

  it("a failed save says so on the line, and Enter tries again", async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({ error: "x" }), { status: 500 })) as typeof fetch;
    const result = render();
    act(() => result.current.edit("a", { counted: "3" }));
    act(() => result.current.saveNow());
    await waitFor(() => assert.equal(result.current.lineSaveState("a"), "failed"));
    assert.equal(result.current.failed, true);

    const calls = fakeFetch();
    act(() => result.current.saveNow());
    await waitFor(() => assert.equal(calls.length, 1));
    assert.equal(result.current.lineSaveState("a"), "saving");
  });
});
