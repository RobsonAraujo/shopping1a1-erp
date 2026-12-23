import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CatalogBoost, CatalogBoosts } from "@/lib/catalog-report/status/catalog-boosts";
import { formatMoneyBRL as brl } from "@/lib/format-money";
import {
  catalogLossReasons,
  type CatalogLossInput,
  type CatalogReasonLine,
} from "@/lib/rotina/view/catalog-loss-reasons";

/** A frase como o usuário lê (as tags no meio do texto). */
function plain(line: CatalogReasonLine): string {
  return line.map((part) => part.text).join("");
}

function reasons(value: CatalogLossInput): string[] {
  return catalogLossReasons(value).map(plain);
}

function b(id: string, status: CatalogBoost["status"], description?: string): CatalogBoost {
  return description ? { id, status, description } : { id, status };
}

// Vencedor comum aos casos reais: Full, frete grátis e envio no mesmo dia.
const WINNER: CatalogBoost[] = [
  b("fulfillment", "boosted"),
  b("free_installments", "opportunity"),
  b("free_shipping", "boosted"),
  b("shipping_collect", "opportunity"),
  b("same_day_shipping", "boosted"),
];

function input(overrides: Partial<CatalogLossInput> = {}): CatalogLossInput {
  return {
    rule: "catalog_losing",
    mlItemId: "MLB1",
    listingTypeId: "gold_special",
    sellerPrice: 174.42,
    winnerItemId: "MLB900",
    winnerPrice: 164,
    boosts: null,
    ownWinner: null,
    ...overrides,
  };
}

function boosts(own: CatalogBoost[], winner: CatalogBoost[] | null = WINNER): CatalogBoosts {
  return { own, winner };
}

describe("catalogLossReasons", () => {
  it("names the winner's advantage the listing lacks, and what ML also points out", () => {
    // Caso DataLink Clássico (22/12/2026).
    const lines = reasons(
      input({
        boosts: boosts([
          b("fulfillment", "boosted"),
          b("free_installments", "opportunity"),
          b("free_shipping", "boosted"),
          b("shipping_collect", "opportunity"),
          b("same_day_shipping", "opportunity"),
          b("lead_time", "opportunity"),
          b("shipping_cost", "boosted"),
        ]),
      }),
    );
    assert.deepEqual(lines, [
      `Quem ganha vende a ${brl(164)} e tem Envio no mesmo dia, que você não tem.`,
      "O ML também aponta como vantagem que você não tem: Prazo de entrega.",
    ]);
  });

  it("says the difference is the price when the winner has no extra advantage", () => {
    // Caso Gorilla Premium (22/12/2026): mesmas vantagens, preço maior.
    const lines = reasons(
      input({
        listingTypeId: "gold_pro",
        sellerPrice: 78.38,
        winnerPrice: 68,
        boosts: boosts([
          b("fulfillment", "boosted"),
          b("free_installments", "opportunity"),
          b("free_shipping", "boosted"),
          b("shipping_collect", "opportunity"),
          b("same_day_shipping", "boosted"),
          b("lead_time", "boosted"),
          b("shipping_cost", "boosted"),
        ]),
      }),
    );
    assert.deepEqual(lines, [
      `Quem ganha vende a ${brl(68)}, sem vantagem a mais que você: a diferença é o preço.`,
      "O ML não está contando Parcelamento sem juros neste Premium.",
    ]);
  });

  it("does not repeat the Premium installments warning in the 'also' line", () => {
    const lines = reasons(
      input({
        listingTypeId: "gold_pro",
        boosts: boosts(
          [b("free_installments", "opportunity"), b("lead_time", "opportunity")],
          [b("fulfillment", "boosted")],
        ),
      }),
    );
    assert.deepEqual(lines, [
      `Quem ganha vende a ${brl(164)}, sem vantagem a mais que você: a diferença é o preço.`,
      "O ML também aponta como vantagem que você não tem: Prazo de entrega.",
      "O ML não está contando Parcelamento sem juros neste Premium.",
    ]);
  });

  it("does not warn about a Premium whose installments count", () => {
    const lines = reasons(
      input({
        listingTypeId: "gold_pro",
        boosts: boosts([b("free_installments", "boosted"), b("same_day_shipping", "opportunity")]),
      }),
    );
    assert.deepEqual(lines, [
      `Quem ganha vende a ${brl(164)} e tem Envio no mesmo dia, que você não tem.`,
    ]);
  });

  it("talks about sharing the 1st place, without blaming the price at the same price", () => {
    const lines = reasons(
      input({
        rule: "catalog_shared",
        sellerPrice: 68,
        winnerPrice: 68,
        boosts: boosts([b("fulfillment", "boosted"), b("same_day_shipping", "boosted")]),
      }),
    );
    assert.deepEqual(lines, [
      `Quem divide o 1º lugar com você vende a ${brl(68)}, sem vantagem a mais que você.`,
    ]);
  });

  it("points to the store's own listing when it is the winner", () => {
    const lines = reasons(
      input({
        mlItemId: "MLB2",
        listingTypeId: "gold_pro",
        winnerItemId: "MLB1",
        winnerPrice: 68,
        boosts: boosts([b("same_day_shipping", "opportunity")]),
        ownWinner: { mlItemId: "MLB1", listingTypeId: "gold_special" },
      }),
    );
    assert.deepEqual(lines, ["Quem ganha é o seu Clássico (MLB1)."]);
  });

  it("falls back to a generic name for an own winner of unknown type", () => {
    const lines = reasons(
      input({ winnerItemId: "MLB7", ownWinner: { mlItemId: "MLB7", listingTypeId: null } }),
    );
    assert.deepEqual(lines, ["Quem ganha é outro anúncio seu (MLB7)."]);
  });

  it("explains nothing about the winner when the listing itself is the winner", () => {
    const lines = reasons(
      input({
        rule: "catalog_shared",
        winnerItemId: "MLB1",
        boosts: boosts([b("same_day_shipping", "opportunity")]),
      }),
    );
    assert.deepEqual(lines, []);
  });

  it("shows only the winner's price when ML did not send the winner's advantages", () => {
    const lines = reasons(
      input({ boosts: boosts([b("same_day_shipping", "opportunity")], null) }),
    );
    assert.deepEqual(lines, [`Quem ganha vende a ${brl(164)}.`]);
  });

  it("returns nothing without a winner", () => {
    assert.deepEqual(reasons(input({ winnerItemId: null, winnerPrice: null })), []);
  });

  it("uses ML's description for an advantage it does not know yet", () => {
    const lines = reasons(
      input({
        boosts: boosts(
          [b("new_boost", "opportunity", "Selo novo")],
          [b("new_boost", "boosted", "Selo novo")],
        ),
      }),
    );
    assert.deepEqual(lines, [`Quem ganha vende a ${brl(164)} e tem Selo novo, que você não tem.`]);
  });

  it("marks each advantage as a tag, with the list separators as text", () => {
    const [line] = catalogLossReasons(
      input({
        boosts: boosts(
          [b("same_day_shipping", "opportunity"), b("fulfillment", "opportunity")],
          [b("same_day_shipping", "boosted"), b("fulfillment", "boosted")],
        ),
      }),
    );
    assert.deepEqual(line, [
      { kind: "text", text: `Quem ganha vende a ${brl(164)} e tem ` },
      { kind: "tag", text: "Envio no mesmo dia" },
      { kind: "text", text: " e " },
      { kind: "tag", text: "Full" },
      { kind: "text", text: ", que você não tem." },
    ]);
  });

  it("tags the installments in the Premium warning", () => {
    const lines = catalogLossReasons(
      input({ listingTypeId: "gold_pro", winnerItemId: null, boosts: boosts([b("free_installments", "opportunity")]) }),
    );
    assert.deepEqual(lines, [
      [
        { kind: "text", text: "O ML não está contando " },
        { kind: "tag", text: "Parcelamento sem juros" },
        { kind: "text", text: " neste Premium." },
      ],
    ]);
  });
});
