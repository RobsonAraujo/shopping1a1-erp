import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { withoutInactiveProductCycles } from "@/lib/compras/board/board-visible-cycles";

describe("withoutInactiveProductCycles", () => {
  it("tira os ciclos de produto desativado e mantém o resto", () => {
    const cycles = [
      { mlItemId: "MLB1", kind: "full" },
      { mlItemId: "MLB2", kind: "full" },
      { mlItemId: "MLB3", kind: "purchase" },
    ];
    const result = withoutInactiveProductCycles(cycles, new Set(["MLB2"]));
    assert.deepEqual(
      result.map((cycle) => cycle.mlItemId),
      ["MLB1", "MLB3"],
    );
  });

  it("mantém anúncio sem cadastro (não está no conjunto de inativos)", () => {
    const cycles = [{ mlItemId: "MLB9" }];
    assert.deepEqual(withoutInactiveProductCycles(cycles, new Set(["MLB1"])), cycles);
  });

  it("sem inativos devolve a mesma lista", () => {
    const cycles = [{ mlItemId: "MLB1" }];
    assert.equal(withoutInactiveProductCycles(cycles, new Set()), cycles);
  });
});
