import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { interleaveListPtBr, joinListPtBr } from "@/lib/format-list";

describe("interleaveListPtBr", () => {
  it("puts the pt-BR separators between the items, keeping them apart", () => {
    const parts = interleaveListPtBr(
      [{ tag: "a" }, { tag: "b" }, { tag: "c" }],
      (text) => ({ tag: `sep:${text}` }),
    );
    assert.deepEqual(
      parts.map((part) => part.tag),
      ["a", "sep:, ", "b", "sep: e ", "c"],
    );
  });

  it("returns an empty list or the only item without separators", () => {
    assert.deepEqual(interleaveListPtBr([], (text) => text), []);
    assert.deepEqual(interleaveListPtBr(["a"], (text) => text), ["a"]);
  });
});

describe("joinListPtBr", () => {
  it("returns an empty string for an empty list", () => {
    assert.equal(joinListPtBr([]), "");
  });

  it("returns the only item as is", () => {
    assert.equal(joinListPtBr(["Full"]), "Full");
  });

  it("joins two items with 'e'", () => {
    assert.equal(joinListPtBr(["Full", "frete grátis"]), "Full e frete grátis");
  });

  it("joins three or more with commas and a final 'e'", () => {
    assert.equal(joinListPtBr(["a", "b", "c", "d"]), "a, b, c e d");
  });
});
