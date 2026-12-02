import assert from "node:assert/strict";
import { afterEach, before, beforeEach, describe, it, mock } from "node:test";
import { within } from "@testing-library/dom";
import type * as RefresherModule from "@/components/insights/curva-a/CurvaARefresher";
import { act, renderIntoDocument, waitFor } from "@/test-setup/render";

let refreshes = 0;
const router = { refresh: () => (refreshes += 1) };
void mock.module("next/navigation", { namedExports: { useRouter: () => router } });

let refresher: typeof RefresherModule;
before(async () => {
  refresher = await import("@/components/insights/curva-a/CurvaARefresher");
});

const originalFetch = globalThis.fetch;
let cleanup: (() => void) | null = null;
let responses: Response[] = [];
let requests = 0;

beforeEach(() => {
  refreshes = 0;
  requests = 0;
  globalThis.fetch = (async () => {
    requests += 1;
    return responses.shift() ?? new Response(null, { status: 500 });
  }) as typeof fetch;
});
afterEach(() => {
  cleanup?.();
  cleanup = null;
  globalThis.fetch = originalFetch;
});

function stream(...events: unknown[]): Response {
  return new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""), {
    headers: { "Content-Type": "text/event-stream" },
  });
}

const done = (status: string) => ({ type: "done", result: { status } });

function render(element: React.ReactElement) {
  const view = renderIntoDocument(element);
  cleanup = view.unmount;
  return within(view.container);
}

describe("CurvaAFirstRead", () => {
  it("shows the progress and opens the result when the reading ends", async () => {
    responses = [stream({ type: "progress", done: 1200, total: 4800 }, done("updated"))];
    const screen = render(<refresher.CurvaAFirstRead />);
    await waitFor(() => assert.equal(refreshes, 1));
    assert.ok(screen.getByText("1.200 de 4.800 pedidos"));
    assert.equal(screen.getByRole("progressbar").getAttribute("aria-valuenow"), "25");
    assert.equal(requests, 1);
  });

  it("offers another try after a failure", async () => {
    responses = [
      stream({ type: "error", message: "curva_a_refresh_failed" }),
      stream(done("updated")),
    ];
    const screen = render(<refresher.CurvaAFirstRead />);
    await waitFor(() => assert.ok(screen.getByRole("alert")));
    assert.equal(refreshes, 0);

    act(() => screen.getByRole("button", { name: "Tentar de novo" }).click());
    await waitFor(() => assert.equal(refreshes, 1));
  });

  it("treats a stream cut in the middle as a failure", async () => {
    responses = [stream({ type: "progress", done: 50, total: 4800 })];
    const screen = render(<refresher.CurvaAFirstRead />);
    await waitFor(() => assert.ok(screen.getByRole("alert")));
  });
});

describe("CurvaABackgroundRefresh", () => {
  it("updates quietly while the previous result stays on screen", async () => {
    responses = [stream(done("updated"))];
    const screen = render(<refresher.CurvaABackgroundRefresh />);
    assert.ok(screen.getByText("Incluindo as vendas até ontem…"));
    await waitFor(() => assert.equal(refreshes, 1));
  });

  it("waits for the other tab instead of opening a half result", async () => {
    responses = [stream(done("busy"))];
    render(<refresher.CurvaABackgroundRefresh />);
    await waitFor(() => assert.equal(requests, 1));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    assert.equal(refreshes, 0);
  });
});
