import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { kanbanNotesConfig } from "@/config/kanban";
import { kanbanNoteTextSchema, type KanbanBoardNoteView } from "@/lib/kanban/kanban-notes";
import {
  createKanbanBoardNote,
  deleteKanbanBoardNote,
  loadKanbanBoardNotes,
  type KanbanNotesDb,
} from "@/lib/kanban/kanban-notes-data";

type StoredNote = KanbanBoardNoteView & { organizationId: string; kind: "purchase" | "full" };

/** Banco falso em memória: guarda as notas e o que cada chamada recebeu. */
function fakeDb(initial: StoredNote[] = []) {
  const rows = [...initial];
  const calls: { method: string; args: unknown }[] = [];
  let nextId = 1;
  const db: KanbanNotesDb = {
    kanbanBoardNote: {
      async findMany(args) {
        calls.push({ method: "findMany", args });
        return rows
          .filter((r) => r.organizationId === args.where.organizationId && r.kind === args.where.kind)
          .slice(0, args.take)
          .map(({ id, text }) => ({ id, text }));
      },
      async count(args) {
        calls.push({ method: "count", args });
        return rows.filter(
          (r) => r.organizationId === args.where.organizationId && r.kind === args.where.kind,
        ).length;
      },
      async create(args) {
        calls.push({ method: "create", args });
        const row = { id: `note-${nextId++}`, ...args.data };
        rows.unshift(row);
        return { id: row.id, text: row.text };
      },
      async deleteMany(args) {
        calls.push({ method: "deleteMany", args });
        const index = rows.findIndex(
          (r) => r.id === args.where.id && r.organizationId === args.where.organizationId,
        );
        if (index < 0) return { count: 0 };
        rows.splice(index, 1);
        return { count: 1 };
      },
    },
  };
  return { db, rows, calls };
}

describe("kanbanNoteTextSchema", () => {
  it("tira os espaços das pontas", () => {
    assert.equal(kanbanNoteTextSchema.parse("  Coleta 12/12 às 9h \n"), "Coleta 12/12 às 9h");
  });

  it("recusa nota vazia ou só com espaços", () => {
    assert.equal(kanbanNoteTextSchema.safeParse("").success, false);
    assert.equal(kanbanNoteTextSchema.safeParse("   \n ").success, false);
  });

  it("recusa nota acima do limite e aceita no limite", () => {
    const max = kanbanNotesConfig.maxChars;
    assert.equal(kanbanNoteTextSchema.safeParse("a".repeat(max)).success, true);
    assert.equal(kanbanNoteTextSchema.safeParse("a".repeat(max + 1)).success, false);
  });
});

describe("loadKanbanBoardNotes", () => {
  it("traz só as notas da organização e do quadro pedidos", async () => {
    const { db } = fakeDb([
      { id: "a", text: "Full da org 1", organizationId: "org-1", kind: "full" },
      { id: "b", text: "Compras da org 1", organizationId: "org-1", kind: "purchase" },
      { id: "c", text: "Full da org 2", organizationId: "org-2", kind: "full" },
    ]);
    const notes = await loadKanbanBoardNotes("org-1", "full", db);
    assert.deepEqual(notes, [{ id: "a", text: "Full da org 1" }]);
  });
});

describe("createKanbanBoardNote", () => {
  it("grava a nota no quadro da organização da sessão", async () => {
    const { db, rows } = fakeDb();
    const result = await createKanbanBoardNote("org-1", "full", "Falta etiqueta do kit", db);
    assert.equal(result.ok, true);
    assert.deepEqual(rows[0], {
      id: "note-1",
      organizationId: "org-1",
      kind: "full",
      text: "Falta etiqueta do kit",
    });
  });

  it("recusa ao chegar no teto de notas do quadro, sem gravar", async () => {
    const full = Array.from({ length: kanbanNotesConfig.maxPerBoard }, (_, i) => ({
      id: `n${i}`,
      text: "x",
      organizationId: "org-1",
      kind: "full" as const,
    }));
    const { db, calls } = fakeDb(full);
    const result = await createKanbanBoardNote("org-1", "full", "mais uma", db);
    assert.deepEqual(result, { ok: false, reason: "limit" });
    assert.equal(calls.some((c) => c.method === "create"), false);
  });

  it("o teto é por quadro: o outro quadro cheio não bloqueia", async () => {
    const fullBoard = Array.from({ length: kanbanNotesConfig.maxPerBoard }, (_, i) => ({
      id: `n${i}`,
      text: "x",
      organizationId: "org-1",
      kind: "full" as const,
    }));
    const { db } = fakeDb(fullBoard);
    const result = await createKanbanBoardNote("org-1", "purchase", "nota de compras", db);
    assert.equal(result.ok, true);
  });
});

describe("deleteKanbanBoardNote", () => {
  it("apaga a nota da organização da sessão", async () => {
    const { db, rows } = fakeDb([{ id: "a", text: "x", organizationId: "org-1", kind: "full" }]);
    assert.deepEqual(await deleteKanbanBoardNote("org-1", "a", db), { ok: true });
    assert.equal(rows.length, 0);
  });

  it("negado: nota de outra organização não é apagada e volta not_found", async () => {
    const { db, rows, calls } = fakeDb([
      { id: "a", text: "da org 2", organizationId: "org-2", kind: "full" },
    ]);
    const result = await deleteKanbanBoardNote("org-1", "a", db);
    assert.deepEqual(result, { ok: false, reason: "not_found" });
    assert.equal(rows.length, 1);
    // O filtro de tenant vai sempre na query, não só na conferência depois.
    assert.deepEqual(calls[0], {
      method: "deleteMany",
      args: { where: { id: "a", organizationId: "org-1" } },
    });
  });

  it("nota que não existe volta not_found", async () => {
    const { db } = fakeDb();
    assert.deepEqual(await deleteKanbanBoardNote("org-1", "sumiu", db), {
      ok: false,
      reason: "not_found",
    });
  });
});
