import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { groupRowsByProduct } from "../group-rows-by-product";

const first = <T,>(group: T[]): T => group[0]!;
const ids = (groups: { mlItemId: string }[][]) => groups.map((g) => g.map((r) => r.mlItemId));

describe("groupRowsByProduct", () => {
  it("joins sale options of the same physical product even with different SKU texts", () => {
    const rows = [
      { mlItemId: "MLB1", sku: "A" },
      { mlItemId: "MLB2", sku: "A premium" },
      { mlItemId: "MLB3", sku: "B" },
    ];
    const principalOf = (id: string) => (id === "MLB2" ? "MLB1" : id);
    assert.deepEqual(ids(groupRowsByProduct(rows, first, principalOf)), [["MLB1", "MLB2"], ["MLB3"]]);
  });

  it("then joins listings that share the SKU", () => {
    const rows = [
      { mlItemId: "MLB1", sku: "A" },
      { mlItemId: "MLB2", sku: "A" },
    ];
    assert.deepEqual(ids(groupRowsByProduct(rows, first)), [["MLB1", "MLB2"]]);
  });

  it("never joins listings without SKU", () => {
    const rows = [
      { mlItemId: "MLB1", sku: null },
      { mlItemId: "MLB2", sku: null },
    ];
    assert.deepEqual(ids(groupRowsByProduct(rows, first)), [["MLB1"], ["MLB2"]]);
  });
});
