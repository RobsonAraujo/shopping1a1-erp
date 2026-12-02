import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeCountTiming,
  nextCountedAt,
  wasOnShelfAt,
  type TimingMovement,
} from "../stock-count-timing";
import type { ShipmentDispatch } from "@/lib/stock/sync/stock-ml-read";

/** Hora do dia 01/12/2026 (UTC) — só para ler os cenários. */
const at = (hhmm: string, day = "2026-12-01") => new Date(`${day}T${hhmm}:00.000Z`);

const OPENED = at("07:00");

function sale(input: {
  units: number;
  soldAt: Date;
  recordedAt?: Date;
  shipmentId?: string | null;
  order?: string;
}): TimingMovement {
  return {
    type: "sale",
    quantity: -input.units,
    occurredAt: input.soldAt,
    createdAt: input.recordedAt ?? input.soldAt,
    sourceId: input.order ?? `order-${input.soldAt.toISOString()}`,
    sourceLineKey: "MLB1",
    shipmentId: input.shipmentId === undefined ? `ship-${input.soldAt.toISOString()}` : input.shipmentId,
  };
}

function shipped(id: string, when: Date | null, status = when ? "shipped" : "ready_to_ship"): [string, ShipmentDispatch] {
  return [id, { status, shippedAt: when }];
}

describe("computeCountTiming — each product freezes when it is counted", () => {
  it("counted 20 in the morning, 5 Flex sold and shipped in the afternoon: stays 15", () => {
    const s = sale({ units: 5, soldAt: at("14:00"), shipmentId: "S1" });
    const result = computeCountTiming({
      countedQty: 20,
      countedAt: at("09:00"),
      openedAt: OPENED,
      ownNow: 15,
      movements: [s],
      dispatch: new Map([shipped("S1", at("16:00"))]),
    });
    assert.equal(result.ownAtCount, 20);
    assert.equal(result.expectedAtCount, 20);
    assert.equal(result.adjustment, 0);
    assert.equal(result.salesAfterCount, 5);
    // Saldo final = agora + ajuste.
    assert.equal(15 + result.adjustment, 15);
  });

  it("5 sold and shipped before the product was counted: no double deduction", () => {
    const s = sale({ units: 5, soldAt: at("08:00"), shipmentId: "S2" });
    const result = computeCountTiming({
      countedQty: 15,
      countedAt: at("09:00"),
      openedAt: OPENED,
      ownNow: 15,
      movements: [s],
      dispatch: new Map([shipped("S2", at("08:30"))]),
    });
    assert.equal(result.expectedAtCount, 15);
    assert.equal(result.adjustment, 0);
    assert.equal(result.salesBeforeCount, 5);
  });

  it("sold before the count but still on the shelf (shipped later) is expected on the shelf", () => {
    const s = sale({ units: 1, soldAt: at("10:00"), shipmentId: "S3" });
    const result = computeCountTiming({
      countedQty: 20,
      countedAt: at("11:00"),
      openedAt: OPENED,
      ownNow: 19,
      movements: [s],
      dispatch: new Map([shipped("S3", at("16:00"))]),
    });
    assert.equal(result.ownAtCount, 19);
    assert.equal(result.pendingAtCount, 1);
    assert.equal(result.adjustment, 0);
  });

  it("a sale waiting at the opening that ships before the count is not expected anymore", () => {
    const s = sale({ units: 1, soldAt: at("18:00", "2026-11-30"), shipmentId: "S4" });
    const result = computeCountTiming({
      countedQty: 19,
      countedAt: at("09:00"),
      openedAt: OPENED,
      ownNow: 19,
      movements: [s],
      dispatch: new Map([shipped("S4", at("08:00"))]),
    });
    assert.equal(result.pendingAtCount, 0);
    assert.equal(result.adjustment, 0);
  });

  it("sale cancelled before shipping: the unit never left the shelf", () => {
    const s = sale({ units: 1, soldAt: at("10:00"), shipmentId: "S5", order: "o5" });
    const reversal: TimingMovement = {
      type: "sale_reversal",
      quantity: 1,
      occurredAt: at("12:00"),
      createdAt: at("12:05"),
      sourceId: "o5",
      sourceLineKey: "MLB1",
      shipmentId: "S5",
    };
    const dispatch = new Map([shipped("S5", null, "cancelled")]);
    const countedBetween = computeCountTiming({
      countedQty: 20,
      countedAt: at("11:00"),
      openedAt: OPENED,
      ownNow: 20,
      movements: [s, reversal],
      dispatch,
    });
    assert.equal(countedBetween.expectedAtCount, 20);
    assert.equal(countedBetween.adjustment, 0);

    const countedAfter = computeCountTiming({
      countedQty: 20,
      countedAt: at("13:00"),
      openedAt: OPENED,
      ownNow: 20,
      movements: [s, reversal],
      dispatch,
    });
    assert.equal(countedAfter.expectedAtCount, 20);
    assert.equal(countedAfter.adjustment, 0);
  });

  it("an entry launched after the count is not expected on the shelf, and is flagged to check", () => {
    const entry: TimingMovement = {
      type: "entry",
      quantity: 50,
      occurredAt: at("03:00"),
      createdAt: at("15:00"),
      sourceId: "e1",
      sourceLineKey: "0",
      shipmentId: null,
    };
    const result = computeCountTiming({
      countedQty: 10,
      countedAt: at("11:00"),
      openedAt: OPENED,
      ownNow: 60,
      movements: [entry],
      dispatch: new Map(),
    });
    assert.equal(result.ownAtCount, 10);
    assert.equal(result.adjustment, 0);
    assert.equal(result.otherMovementsAfterCount, 1);
  });

  it("an entry launched before the count is expected on the shelf", () => {
    const entry: TimingMovement = {
      type: "entry",
      quantity: 50,
      occurredAt: at("08:00"),
      createdAt: at("08:00"),
      sourceId: "e1",
      sourceLineKey: "0",
      shipmentId: null,
    };
    const result = computeCountTiming({
      countedQty: 60,
      countedAt: at("11:00"),
      openedAt: OPENED,
      ownNow: 60,
      movements: [entry],
      dispatch: new Map(),
    });
    assert.equal(result.adjustment, 0);
  });

  it("a sale without ML shipping (pickup) left at the sale time", () => {
    const s = sale({ units: 2, soldAt: at("10:00"), shipmentId: null });
    const result = computeCountTiming({
      countedQty: 8,
      countedAt: at("11:00"),
      openedAt: OPENED,
      ownNow: 8,
      movements: [s],
      dispatch: new Map(),
    });
    assert.equal(result.pendingAtCount, 0);
    assert.equal(result.adjustment, 0);
  });

  it("uses the order time, not the sync time, for sales recorded late", () => {
    const s = sale({ units: 1, soldAt: at("10:50"), recordedAt: at("11:10"), shipmentId: "S6" });
    const result = computeCountTiming({
      countedQty: 19,
      countedAt: at("11:00"),
      openedAt: OPENED,
      ownNow: 19,
      movements: [s],
      dispatch: new Map([shipped("S6", at("10:55"))]),
    });
    assert.equal(result.ownAtCount, 19);
    assert.equal(result.adjustment, 0);
  });

  it("goods on the way to the Full count as on the shelf", () => {
    const result = computeCountTiming({
      countedQty: 30,
      inTransitQty: 50,
      countedAt: at("11:00"),
      openedAt: OPENED,
      ownNow: 80,
      movements: [],
      dispatch: new Map(),
    });
    assert.equal(result.adjustment, 0);
  });

  it("a real shortage becomes a negative adjustment", () => {
    const result = computeCountTiming({
      countedQty: 17,
      countedAt: at("09:00"),
      openedAt: OPENED,
      ownNow: 20,
      movements: [],
      dispatch: new Map(),
    });
    assert.equal(result.adjustment, -3);
  });
});

describe("wasOnShelfAt", () => {
  it("unknown shipment counts as gone (conservative)", () => {
    assert.equal(wasOnShelfAt(undefined, at("10:00")), false);
  });

  it("shipped without a date counts as gone", () => {
    assert.equal(wasOnShelfAt({ status: "delivered", shippedAt: null }, at("10:00")), false);
  });
});

describe("nextCountedAt", () => {
  const now = at("14:32");

  it("the first typing marks the time", () => {
    assert.deepEqual(nextCountedAt({ countedQty: null, countedAt: null }, 12, now), now);
  });

  it("fixing the number keeps the original time", () => {
    assert.deepEqual(nextCountedAt({ countedQty: 12, countedAt: at("09:00") }, 13, now), at("09:00"));
  });

  it("clearing the line clears the time", () => {
    assert.equal(nextCountedAt({ countedQty: 12, countedAt: at("09:00") }, null, now), null);
  });

  it("a line counted before the field existed keeps no time (uses the opening)", () => {
    assert.equal(nextCountedAt({ countedQty: 12, countedAt: null }, 13, now), null);
  });
});
