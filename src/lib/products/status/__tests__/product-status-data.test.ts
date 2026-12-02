import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  setProductActiveStatus,
  type ProductStatusDb,
} from "@/lib/products/status/product-status-data";

type Row = { mlItemId: string; organizationId: string; active: boolean };

function fakeDb(rows: Row[]) {
  const calls: unknown[] = [];
  const db: ProductStatusDb = {
    product: {
      async updateMany(args) {
        calls.push(args);
        let count = 0;
        for (const row of rows) {
          if (row.mlItemId === args.where.mlItemId && row.organizationId === args.where.organizationId) {
            row.active = args.data.active;
            count += 1;
          }
        }
        return { count };
      },
    },
  };
  return { db, rows, calls };
}

describe("setProductActiveStatus", () => {
  it("desativa o produto da organização da sessão", async () => {
    const { db, rows } = fakeDb([{ mlItemId: "MLB1", organizationId: "org-1", active: true }]);
    const result = await setProductActiveStatus("org-1", "MLB1", false, db);
    assert.deepEqual(result, { ok: true, product: { mlItemId: "MLB1", active: false } });
    assert.equal(rows[0].active, false);
  });

  it("reativa", async () => {
    const { db } = fakeDb([{ mlItemId: "MLB1", organizationId: "org-1", active: false }]);
    const result = await setProductActiveStatus("org-1", "MLB1", true, db);
    assert.deepEqual(result, { ok: true, product: { mlItemId: "MLB1", active: true } });
  });

  it("negado: produto de outra organização não muda e volta not_found", async () => {
    const { db, rows, calls } = fakeDb([
      { mlItemId: "MLB1", organizationId: "org-2", active: true },
    ]);
    const result = await setProductActiveStatus("org-1", "MLB1", false, db);
    assert.deepEqual(result, { ok: false, reason: "not_found" });
    assert.equal(rows[0].active, true);
    assert.deepEqual(calls[0], {
      where: { mlItemId: "MLB1", organizationId: "org-1" },
      data: { active: false },
    });
  });

  it("anúncio sem cadastro (o Kanban mostra) volta not_found", async () => {
    const { db } = fakeDb([]);
    assert.deepEqual(await setProductActiveStatus("org-1", "MLB9", false, db), {
      ok: false,
      reason: "not_found",
    });
  });
});
