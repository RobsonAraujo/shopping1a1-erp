import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { splitTutorialText, unknownTutorialTokens } from "../tutorial-text";

describe("splitTutorialText", () => {
  it("turns {ajuda} into the help icon in the middle of the sentence", () => {
    assert.deepEqual(splitTutorialText("Rever no {ajuda} ao lado do título."), [
      { kind: "text", value: "Rever no " },
      { kind: "icon", name: "ajuda" },
      { kind: "text", value: " ao lado do título." },
    ]);
  });

  it("handles icons at the edges and plain text", () => {
    assert.deepEqual(splitTutorialText("{tour} Ver o tour"), [
      { kind: "icon", name: "tour" },
      { kind: "text", value: " Ver o tour" },
    ]);
    assert.deepEqual(splitTutorialText("Só texto."), [{ kind: "text", value: "Só texto." }]);
  });

  it("keeps an unknown marker as text and reports it", () => {
    assert.deepEqual(splitTutorialText("a {xyz} b"), [{ kind: "text", value: "a {xyz} b" }]);
    assert.deepEqual(unknownTutorialTokens("a {xyz} b {ajuda}"), ["xyz"]);
  });
});
