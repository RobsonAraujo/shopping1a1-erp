import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { countLineAdjustment, countLineView } from "../stock-count-view";

describe("countLineAdjustment", () => {
  it("not counted means no adjustment (blank is not zero)", () => {
    assert.equal(countLineAdjustment({ countedQty: null, expectedOwnQty: 10, pendingShipmentQty: 0 }), null);
  });

  it("counted zero is a real count", () => {
    assert.equal(countLineAdjustment({ countedQty: 0, expectedOwnQty: 3, pendingShipmentQty: 0 }), -3);
  });

  it("sold but not shipped units are still on the shelf", () => {
    // Em casa 8 (já baixou 2 vendas), 2 ainda esperando a coleta: na prateleira tem 10.
    assert.equal(countLineAdjustment({ countedQty: 10, expectedOwnQty: 8, pendingShipmentQty: 2 }), 0);
    assert.equal(countLineAdjustment({ countedQty: 9, expectedOwnQty: 8, pendingShipmentQty: 2 }), -1);
  });

  it("found more than expected", () => {
    assert.equal(countLineAdjustment({ countedQty: 12, expectedOwnQty: 10, pendingShipmentQty: 0 }), 2);
  });
});

describe("countLineView", () => {
  const base = {
    status: "counting" as const,
    countedQty: 18,
    expectedOwnQty: 20,
    pendingShipmentQty: 0,
    adjustmentQty: null,
    expectedAtCountQty: null,
    changedSinceOpening: false,
  };

  it("open count without movement since the opening shows the difference against the opening", () => {
    assert.deepEqual(countLineView(base), { expected: 20, diff: -2, settlesAtApproval: false });
  });

  it("open count with a sale since the opening leaves the difference to the approval", () => {
    assert.deepEqual(countLineView({ ...base, changedSinceOpening: true }), {
      expected: 20,
      diff: null,
      settlesAtApproval: true,
    });
  });

  it("not counted has no difference", () => {
    assert.deepEqual(countLineView({ ...base, countedQty: null, changedSinceOpening: true }), {
      expected: 20,
      diff: null,
      settlesAtApproval: false,
    });
  });

  it("approved shows what was recorded at the count time", () => {
    assert.deepEqual(
      countLineView({ ...base, status: "approved", adjustmentQty: 0, expectedAtCountQty: 18, changedSinceOpening: true }),
      { expected: 18, diff: 0, settlesAtApproval: false },
    );
  });

  it("approved before the count time existed falls back to the opening", () => {
    assert.deepEqual(countLineView({ ...base, status: "approved", adjustmentQty: -2 }), {
      expected: 20,
      diff: -2,
      settlesAtApproval: false,
    });
  });
});

describe("a caminho do Full", () => {
  it("units already shipped to the Full but not received count as on the shelf", () => {
    // Galpão 80 no sistema; 50 já despachadas para o Full (o ML ainda não recebeu); contou 30.
    assert.equal(countLineAdjustment({ countedQty: 30, inTransitQty: 50, expectedOwnQty: 80, pendingShipmentQty: 0 }), 0);
  });

  it("without it, the shipped units would look missing (and leave twice)", () => {
    assert.equal(countLineAdjustment({ countedQty: 30, expectedOwnQty: 80, pendingShipmentQty: 0 }), -50);
  });

  it("the line view uses it too", () => {
    assert.deepEqual(
      countLineView({
        status: "counting",
        countedQty: 30,
        inTransitQty: 50,
        expectedOwnQty: 80,
        pendingShipmentQty: 0,
        adjustmentQty: null,
        expectedAtCountQty: null,
        changedSinceOpening: false,
      }),
      { expected: 80, diff: 0, settlesAtApproval: false },
    );
  });
});
