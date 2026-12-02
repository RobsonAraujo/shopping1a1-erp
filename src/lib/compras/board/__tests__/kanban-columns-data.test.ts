import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  countColumnBoardCycles,
  type ColumnBoardCyclesDeps,
} from "@/lib/compras/board/kanban-columns-data";

type CycleRow = { organizationId: string; columnId: string; mlItemId: string };

function fakeDeps(cycles: CycleRow[], inactive: string[]) {
  const inactiveCalls: string[][] = [];
  const deps: ColumnBoardCyclesDeps = {
    async findOpenCycleItemIds(organizationId, columnId) {
      return cycles
        .filter((c) => c.organizationId === organizationId && c.columnId === columnId)
        .map((c) => c.mlItemId);
    },
    async loadInactiveIds(_organizationId, mlItemIds) {
      inactiveCalls.push(mlItemIds);
      return new Set(mlItemIds.filter((id) => inactive.includes(id)));
    },
  };
  return { deps, inactiveCalls };
}

describe("countColumnBoardCycles", () => {
  it("coluna só com produtos desativados conta 0 (pode ser excluída)", async () => {
    // Bug de produção: coluna vazia no board recusava a exclusão porque os
    // ciclos de produtos desativados continuavam apontando para ela.
    const { deps } = fakeDeps(
      [
        { organizationId: "org-1", columnId: "col-1", mlItemId: "MLB1" },
        { organizationId: "org-1", columnId: "col-1", mlItemId: "MLB2" },
      ],
      ["MLB1", "MLB2"],
    );
    assert.equal(await countColumnBoardCycles("org-1", "col-1", deps), 0);
  });

  it("produto ativo na coluna continua bloqueando", async () => {
    const { deps } = fakeDeps(
      [
        { organizationId: "org-1", columnId: "col-1", mlItemId: "MLB1" },
        { organizationId: "org-1", columnId: "col-1", mlItemId: "MLB2" },
      ],
      ["MLB2"],
    );
    assert.equal(await countColumnBoardCycles("org-1", "col-1", deps), 1);
  });

  it("não conta ciclos de outra organização nem de outra coluna", async () => {
    const { deps } = fakeDeps(
      [
        { organizationId: "org-2", columnId: "col-1", mlItemId: "MLB1" },
        { organizationId: "org-1", columnId: "col-2", mlItemId: "MLB2" },
      ],
      [],
    );
    assert.equal(await countColumnBoardCycles("org-1", "col-1", deps), 0);
  });

  it("coluna sem ciclos não consulta produtos", async () => {
    const { deps, inactiveCalls } = fakeDeps([], []);
    assert.equal(await countColumnBoardCycles("org-1", "col-1", deps), 0);
    assert.equal(inactiveCalls.length, 0);
  });
});
