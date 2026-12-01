import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lotEffect } from "../stock-lots";
import { EXIT_REASONS, isExitReason, planStockExit } from "../stock-exit";

describe("planStockExit", () => {
  it("perda, avaria, brinde… saem de vez e consomem o lote", () => {
    const [draft] = planStockExit("perda", [{ stockItemId: "a", quantity: 1 }]);
    assert.equal(draft.type, "manual_out");
    assert.equal(draft.quantity, -1);
    assert.equal(draft.reason, "Perda ou extravio");
    assert.equal(lotEffect(draft), 1);
  });

  it("the same product twice gets two lines (unique keys)", () => {
    const drafts = planStockExit("avaria", [
      { stockItemId: "a", quantity: 1 },
      { stockItemId: "a", quantity: 3 },
    ]);
    assert.notEqual(drafts[0].sourceLineKey, drafts[1].sourceLineKey);
  });

  it("ignores empty quantities", () => {
    assert.equal(planStockExit("outro", [{ stockItemId: "a", quantity: 0 }]).length, 0);
  });

  it("Voltou do Full e Entrou no Full só mudam de lugar, sem mexer no lote", () => {
    assert.equal(lotEffect({ type: "full_return", quantity: 4 }), 0);
    assert.equal(lotEffect({ type: "full_inbound", quantity: -4 }), 0);
    assert.equal(lotEffect({ type: "full_inbound", quantity: 4 }), 0);
  });

  it("Envio ao Full is no longer an exit: the Full account deducts the galpão by itself", () => {
    assert.equal(isExitReason("envio_full"), false);
    assert.equal(isExitReason("perda"), true);
    assert.equal(isExitReason("nope"), false);
    assert.equal(Object.keys(EXIT_REASONS)[0], "perda");
  });
});
