import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fullExplainedEffect, medianByTotal, stepFullAccount, type FullAccountState } from "../stock-full-account";

const state = (accountedQty: number, accountedSales: number, deficit = 0): FullAccountState => ({
  accountedQty,
  accountedSales,
  deficit,
});

describe("stepFullAccount — what arrived from the galpão", () => {
  it("the first read only stores the baseline", () => {
    const step = stepFullAccount({ previous: null, totalNow: 120, explainedNow: -40 });
    assert.equal(step.arrived, 0);
    assert.deepEqual(step.next, state(120, -40));
  });

  it("Full 100 → 130 with 20 Full sales in between: 50 arrived", () => {
    const step = stepFullAccount({ previous: state(100, -50), totalNow: 130, explainedNow: -70 });
    assert.equal(step.arrived, 50);
    assert.deepEqual(step.next, state(130, -70));
  });

  it("only sales: nothing arrived", () => {
    const step = stepFullAccount({ previous: state(100, -50), totalNow: 80, explainedNow: -70 });
    assert.equal(step.arrived, 0);
    assert.equal(step.next.deficit, 0);
  });

  it("a sale the sync has not read yet never becomes a fake arrival", () => {
    const dip = stepFullAccount({ previous: state(100, -50), totalNow: 99, explainedNow: -50 });
    assert.equal(dip.arrived, 0);
    assert.equal(dip.next.deficit, 1);
    const recovered = stepFullAccount({ previous: dip.next, totalNow: 99, explainedNow: -51 });
    assert.equal(recovered.arrived, 0);
    assert.equal(recovered.next.deficit, 0);
  });

  it("an arrival during that lag is still counted in full", () => {
    const dip = stepFullAccount({ previous: state(100, -50), totalNow: 99, explainedNow: -50 });
    const arrival = stepFullAccount({ previous: dip.next, totalNow: 149, explainedNow: -51 });
    assert.equal(arrival.arrived, 50);
    assert.equal(arrival.next.deficit, 0);
  });

  it("a withdrawal registered as Voltou do Full only clears the deficit", () => {
    const left = stepFullAccount({ previous: state(100, 0), totalNow: 84, explainedNow: 0 });
    assert.equal(left.next.deficit, 16);
    // "Voltou do Full" +16 no galpão: explica −16 no Full.
    const registered = stepFullAccount({ previous: left.next, totalNow: 84, explainedNow: -16 });
    assert.equal(registered.arrived, 0);
    assert.equal(registered.next.deficit, 0);
  });

  it("a drop never lowers the galpão and absorbs the next rise", () => {
    const lost = stepFullAccount({ previous: state(100, 0), totalNow: 95, explainedNow: 0 });
    assert.equal(lost.arrived, 0);
    const rise = stepFullAccount({ previous: lost.next, totalNow: 145, explainedNow: 0 });
    assert.equal(rise.arrived, 45);
  });

  it("a shipment registered by hand before (history) is not counted twice", () => {
    // Envio registrado: −30 no galpão, explica +30 no Full.
    const registered = stepFullAccount({ previous: state(100, 0), totalNow: 100, explainedNow: 30 });
    assert.equal(registered.arrived, 0);
    assert.equal(registered.next.deficit, 30);
    const received = stepFullAccount({ previous: registered.next, totalNow: 130, explainedNow: 30 });
    assert.equal(received.arrived, 0);
  });
});

describe("fullExplainedEffect", () => {
  it("Full sales and reversals explain the Full", () => {
    assert.equal(fullExplainedEffect({ type: "sale", location: "full", quantity: -2, sourceLineKey: "MLB1" }), -2);
    assert.equal(fullExplainedEffect({ type: "sale_reversal", location: "full", quantity: 2, sourceLineKey: "MLB1" }), 2);
  });

  it("kit components do not leave the component's own Full", () => {
    assert.equal(fullExplainedEffect({ type: "sale", location: "full", quantity: -2, sourceLineKey: "MLB9#item1" }), 0);
  });

  it("sales from the galpão, entries and automatic arrivals do not explain the Full", () => {
    assert.equal(fullExplainedEffect({ type: "sale", location: "own", quantity: -1, sourceLineKey: "MLB1" }), 0);
    assert.equal(fullExplainedEffect({ type: "entry", location: "own", quantity: 10, sourceLineKey: "0" }), 0);
    assert.equal(fullExplainedEffect({ type: "full_inbound", location: "own", quantity: -10, sourceLineKey: "" }), 0);
  });

  it("Voltou do Full left the Full; a shipment registered by hand will enter it", () => {
    assert.equal(fullExplainedEffect({ type: "full_return", location: "own", quantity: 16, sourceLineKey: "" }), -16);
    assert.equal(fullExplainedEffect({ type: "full_transfer", location: "own", quantity: -30, sourceLineKey: "0:a" }), 30);
  });
});

describe("medianByTotal", () => {
  it("ignores one replica that returned an outlier", () => {
    const reads = [{ total: 183 }, { total: 174 }, { total: 174 }];
    assert.equal(medianByTotal(reads, (r) => r.total).total, 174);
  });
});
