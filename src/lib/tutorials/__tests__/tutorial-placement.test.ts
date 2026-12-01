import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { placeTourCard, SCREEN_MARGIN, TARGET_GAP } from "../tutorial-placement";

const desktop = { width: 1280, height: 800 };
const phone = { width: 390, height: 800 };
const card = { width: 380, height: 260 };

describe("placeTourCard", () => {
  it("centers the card when there is no target", () => {
    const placed = placeTourCard(null, card, desktop);
    assert.equal(placed.side, "center");
    assert.equal(placed.left, (1280 - 380) / 2);
    assert.equal(placed.top, (800 - 260) / 2);
  });

  it("puts the card below the target when it fits", () => {
    const placed = placeTourCard({ top: 100, left: 400, width: 200, height: 40 }, card, desktop);
    assert.equal(placed.side, "bottom");
    assert.equal(placed.top, 100 + 40 + TARGET_GAP);
    assert.equal(placed.left, 400 + 100 - 190);
  });

  it("goes above when there is no room below", () => {
    const placed = placeTourCard({ top: 600, left: 400, width: 200, height: 40 }, card, desktop);
    assert.equal(placed.side, "top");
    assert.equal(placed.top, 600 - TARGET_GAP - 260);
  });

  it("stays inside the screen near the edges", () => {
    const placed = placeTourCard({ top: 100, left: 1200, width: 60, height: 30 }, card, desktop);
    assert.equal(placed.left, 1280 - 380 - SCREEN_MARGIN);
    const leftEdge = placeTourCard({ top: 100, left: 0, width: 60, height: 30 }, card, desktop);
    assert.equal(leftEdge.left, SCREEN_MARGIN);
  });

  it("goes beside a tall target, and to the center when the target fills the screen", () => {
    const tall = placeTourCard({ top: 20, left: 40, width: 300, height: 760 }, card, desktop);
    assert.equal(tall.side, "right");
    const full = placeTourCard({ top: 0, left: 0, width: 1280, height: 800 }, card, desktop);
    assert.equal(full.side, "center");
  });

  it("docks at the bottom on a phone, or at the top when the target is low", () => {
    const high = placeTourCard({ top: 120, left: 20, width: 350, height: 60 }, card, phone);
    assert.equal(high.side, "dock-bottom");
    assert.equal(high.top, 800 - 260 - SCREEN_MARGIN);
    const low = placeTourCard({ top: 600, left: 20, width: 350, height: 60 }, card, phone);
    assert.equal(low.side, "dock-top");
    assert.equal(low.top, SCREEN_MARGIN);
  });
});
