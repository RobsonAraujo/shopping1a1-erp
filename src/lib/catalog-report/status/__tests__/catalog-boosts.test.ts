import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseStoredCatalogBoosts,
  readCatalogBoosts,
} from "@/lib/catalog-report/status/catalog-boosts";

// Formato real do `price_to_win?version=v2` (sondagem de 22/12/2026), IDs fictícios.
const V2_PAYLOAD = {
  item_id: "MLB100",
  current_price: 220,
  price_to_win: 146,
  status: "competing",
  boosts: [
    { id: "fulfillment", status: "boosted", description: "Envios Full" },
    { id: "free_installments", status: "boosted", description: "Pagamento sem juros" },
    { id: "same_day_shipping", status: "opportunity", description: "Envios no mesmo dia" },
    { id: "lead_time", status: "opportunity", description: "Prazo de entrega" },
  ],
  winner: {
    item_id: "MLB200",
    price: 164,
    boosts: [
      { id: "fulfillment", status: "boosted", description: "Envios Full" },
      { id: "same_day_shipping", status: "boosted", description: "Envios no mesmo dia" },
    ],
  },
};

describe("readCatalogBoosts", () => {
  it("reads the listing and winner boosts from a v2 payload", () => {
    const boosts = readCatalogBoosts(V2_PAYLOAD);
    assert.ok(boosts);
    assert.deepEqual(
      boosts.own.map((b) => [b.id, b.status]),
      [
        ["fulfillment", "boosted"],
        ["free_installments", "boosted"],
        ["same_day_shipping", "opportunity"],
        ["lead_time", "opportunity"],
      ],
    );
    assert.equal(boosts.own[2].description, "Envios no mesmo dia");
    assert.deepEqual(
      boosts.winner?.map((b) => [b.id, b.status]),
      [
        ["fulfillment", "boosted"],
        ["same_day_shipping", "boosted"],
      ],
    );
  });

  it("returns null for the v1 shape (an object of booleans)", () => {
    const v1 = {
      status: "competing",
      boosts: { fulfillment: true, free_installments: false },
      winner: { item_id: "MLB200", price: 164 },
    };
    assert.equal(readCatalogBoosts(v1), null);
  });

  it("keeps the listing boosts when the winner has none", () => {
    const boosts = readCatalogBoosts({ ...V2_PAYLOAD, winner: { item_id: "MLB200", price: 164 } });
    assert.ok(boosts);
    assert.equal(boosts.own.length, 4);
    assert.equal(boosts.winner, null);
  });

  it("drops entries with an unknown status or no id, keeping the rest", () => {
    const boosts = readCatalogBoosts({
      boosts: [
        { id: "fulfillment", status: "boosted" },
        { id: "new_thing", status: "something_new" },
        { status: "boosted" },
        "garbage",
      ],
    });
    assert.deepEqual(boosts, { own: [{ id: "fulfillment", status: "boosted" }], winner: null });
  });
});

describe("parseStoredCatalogBoosts", () => {
  it("reads back what readCatalogBoosts produced", () => {
    const boosts = readCatalogBoosts(V2_PAYLOAD);
    assert.deepEqual(parseStoredCatalogBoosts(JSON.parse(JSON.stringify(boosts))), boosts);
  });

  it("returns null for null or a malformed value", () => {
    assert.equal(parseStoredCatalogBoosts(null), null);
    assert.equal(parseStoredCatalogBoosts({ own: "x" }), null);
  });
});
