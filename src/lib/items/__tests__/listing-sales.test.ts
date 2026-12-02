import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveClosedPeriods } from "@/lib/closed-periods";
import type { OrderSearchOrder } from "@/lib/mercadolibre/types";
import { buildListingSales, unitsSoldSince } from "../listing-sales";

// 02/12 às 10h em São Paulo: o período atual vai de 02/11 a 01/12.
const PERIODS = resolveClosedPeriods(30, new Date("2026-12-02T13:00:00.000Z"));

let nextId = 1;
function order(dateClosed: string, overrides: Partial<OrderSearchOrder> = {}): OrderSearchOrder {
  return {
    id: nextId++,
    status: "paid",
    date_closed: dateClosed,
    order_items: [{ quantity: 2, unit_price: 50, item: { id: "MLB1" } }],
    ...overrides,
  };
}

describe("buildListingSales", () => {
  it("has one entry per day, including the days without sales", () => {
    const sales = buildListingSales([order("2026-11-02T12:00:00.000-03:00")], ["MLB1"], PERIODS);
    assert.equal(sales.days.length, 30);
    assert.deepEqual(sales.days[0], { ymd: "2026-11-02", revenue: 100, units: 2 });
    assert.deepEqual(sales.days.at(-1), { ymd: "2026-12-01", revenue: 0, units: 0 });
  });

  it("compares with the previous period and leaves today out", () => {
    const sales = buildListingSales(
      [
        order("2026-11-20T12:00:00.000-03:00"),
        order("2026-10-20T12:00:00.000-03:00"),
        order("2026-12-02T09:00:00.000-03:00"),
      ],
      ["MLB1"],
      PERIODS,
    );
    assert.equal(sales.revenue, 100);
    assert.equal(sales.units, 2);
    assert.equal(sales.previousRevenue, 100);
  });

  it("adds the sale options and counts once an order read for two of them", () => {
    const shared = order("2026-11-20T12:00:00.000-03:00", {
      order_items: [
        { quantity: 1, unit_price: 50, item: { id: "MLB1" } },
        { quantity: 1, unit_price: 60, item: { id: "MLB2" } },
        { quantity: 9, unit_price: 99, item: { id: "OUTRO" } },
      ],
    });
    const sales = buildListingSales([shared, shared], ["MLB1", "MLB2"], PERIODS);
    assert.equal(sales.revenue, 110);
    assert.equal(sales.units, 2);
  });

  it("counts only paid orders", () => {
    const sales = buildListingSales(
      [
        order("2026-11-20T12:00:00.000-03:00", { status: "cancelled" }),
        order("2026-11-20T12:00:00.000-03:00", { status: "payment_in_process" }),
      ],
      ["MLB1"],
      PERIODS,
    );
    assert.equal(sales.revenue, 0);
  });
});

describe("unitsSoldSince", () => {
  it("counts every order that was not cancelled since the start of the window", () => {
    const orders = [
      order("2026-12-02T09:00:00.000-03:00"),
      order("2026-12-01T09:00:00.000-03:00", { status: "partially_refunded" }),
      order("2026-12-01T09:00:00.000-03:00", { status: "cancelled" }),
      order("2026-11-01T09:00:00.000-03:00"),
    ];
    assert.equal(unitsSoldSince(orders, ["MLB1"], new Date("2026-11-18T13:00:00.000Z")), 4);
  });
});
