import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OrderSearchOrder } from "@/lib/mercadolibre/types";
import { createCurvaASalesAccumulator, resolveCurvaAWindow } from "../curva-a-sales";

// 02/12 às 10h em São Paulo.
const NOW = new Date("2026-12-02T13:00:00.000Z");
const WINDOW = resolveCurvaAWindow(NOW);

function order(dateClosed: string, overrides: Partial<OrderSearchOrder> = {}): OrderSearchOrder {
  return {
    id: dateClosed,
    status: "paid",
    date_closed: dateClosed,
    order_items: [
      { quantity: 2, unit_price: 50, item: { id: "MLB1", title: "Cabo", seller_sku: "CABO" } },
    ],
    ...overrides,
  };
}

function totals(...orders: OrderSearchOrder[]) {
  const sales = createCurvaASalesAccumulator(WINDOW);
  sales.add(orders);
  return sales.listings();
}

describe("resolveCurvaAWindow", () => {
  it("covers 30 closed days ending yesterday, plus the 30 before", () => {
    assert.equal(WINDOW.periodEnd, "2026-12-01");
    assert.equal(WINDOW.periodStart, "2026-11-02");
    assert.equal(WINDOW.previousStart, "2026-10-03");
    assert.equal(WINDOW.from.toISOString(), "2026-10-03T03:00:00.000Z");
    assert.equal(WINDOW.to.toISOString(), "2026-12-02T02:59:59.999Z");
  });

  it("uses the São Paulo day when the server is already in the next UTC day", () => {
    // 01/12 às 23h em São Paulo.
    assert.equal(resolveCurvaAWindow(new Date("2026-12-02T02:00:00.000Z")).periodEnd, "2026-11-30");
  });
});

describe("createCurvaASalesAccumulator", () => {
  it("splits revenue between the current and the previous period", () => {
    const [row] = totals(
      order("2026-11-02T00:10:00.000-03:00"),
      order("2026-11-01T23:50:00.000-03:00"),
    );
    assert.equal(row?.revenue, 100);
    assert.equal(row?.units, 2);
    assert.equal(row?.previousRevenue, 100);
    assert.equal(row?.sku, "CABO");
  });

  it("puts a sale in the São Paulo day, not in the day of the ML offset", () => {
    // 23h30 em −04:00 do dia 01/11 já é 00h30 do dia 02/11 em São Paulo.
    const [row] = totals(order("2026-11-01T23:30:00.000-04:00"));
    assert.equal(row?.revenue, 100);
    assert.equal(row?.previousRevenue, 0);
  });

  it("keeps the trend from the oldest to the newest block", () => {
    const [row] = totals(
      order("2026-10-03T12:00:00.000-03:00"),
      order("2026-12-01T12:00:00.000-03:00"),
    );
    assert.equal(row?.trend.length, 12);
    assert.equal(row?.trend[0], 100);
    assert.equal(row?.trend[11], 100);
  });

  it("ignores cancelled orders, today's sales and orders without a date", () => {
    assert.deepEqual(
      totals(
        order("2026-11-20T12:00:00.000-03:00", { status: "cancelled" }),
        order("2026-12-02T09:00:00.000-03:00"),
        order("", { date_closed: undefined }),
      ),
      [],
    );
  });
});
