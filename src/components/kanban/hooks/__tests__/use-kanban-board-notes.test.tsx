import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { act, renderHook, waitFor } from "@/test-setup/render";
import { useKanbanBoardNotes } from "../use-kanban-board-notes";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const INITIAL = [
  { id: "a", text: "primeira" },
  { id: "b", text: "segunda" },
  { id: "c", text: "terceira" },
];

describe("useKanbanBoardNotes", () => {
  it("adiciona no topo com o id do servidor e manda o quadro certo", async () => {
    let sentBody: unknown = null;
    globalThis.fetch = async (_url, init) => {
      sentBody = JSON.parse(String(init?.body));
      return jsonResponse({ note: { id: "new", text: "nova" } }, 201);
    };
    const { result, unmount } = renderHook(() => useKanbanBoardNotes("full", INITIAL));
    let saved = false;
    await act(async () => {
      saved = await result.current.add("nova");
    });
    assert.equal(saved, true);
    assert.deepEqual(sentBody, { kind: "full", text: "nova" });
    assert.deepEqual(
      result.current.notes.map((n) => n.id),
      ["new", "a", "b", "c"],
    );
    unmount();
  });

  it("não adiciona quando o servidor recusa (teto do quadro)", async () => {
    globalThis.fetch = async () => jsonResponse({ error: "kanban_notes_limit" }, 409);
    const { result, unmount } = renderHook(() => useKanbanBoardNotes("full", INITIAL));
    let saved = true;
    await act(async () => {
      saved = await result.current.add("nova");
    });
    assert.equal(saved, false);
    assert.equal(result.current.notes.length, 3);
    unmount();
  });

  it("apaga na hora e devolve a nota ao mesmo lugar se falhar", async () => {
    let resolve: (response: Response) => void = () => {};
    globalThis.fetch = () => new Promise<Response>((r) => (resolve = r));
    const { result, unmount } = renderHook(() => useKanbanBoardNotes("full", INITIAL));
    let removal: Promise<void> = Promise.resolve();
    act(() => {
      removal = result.current.remove("b");
    });
    assert.deepEqual(
      result.current.notes.map((n) => n.id),
      ["a", "c"],
    );
    await act(async () => {
      resolve(jsonResponse({ error: "kanban_note_delete_failed" }, 500));
      await removal;
    });
    await waitFor(() => {
      assert.deepEqual(
        result.current.notes.map((n) => n.id),
        ["a", "b", "c"],
      );
    });
    unmount();
  });

  it("nota que outra pessoa já apagou (404) continua apagada", async () => {
    globalThis.fetch = async () => jsonResponse({ error: "kanban_note_not_found" }, 404);
    const { result, unmount } = renderHook(() => useKanbanBoardNotes("purchase", INITIAL));
    await act(async () => {
      await result.current.remove("a");
    });
    assert.deepEqual(
      result.current.notes.map((n) => n.id),
      ["b", "c"],
    );
    unmount();
  });
});
