import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldSuggestCostLeveling } from "@/lib/products/product-leveling-suggestion";

// Meio-dia de 15/12 em São Paulo (UTC−3).
const NOW = new Date("2026-12-15T15:00:00.000Z");

function product(createdAt: string, needsCostReview = false) {
  return { createdAt: new Date(createdAt), needsCostReview };
}

describe("shouldSuggestCostLeveling", () => {
  it("não sugere no primeiro custo de um produto do cadastro em lote (custo 0 pendente)", () => {
    // Bug: preencher o custo pela primeira vez sugeria nivelar o passado com custo 0.
    const imported = product("2026-12-01T12:00:00.000Z", true);
    assert.equal(shouldSuggestCostLeveling(imported, ["unitCostNf"], NOW), false);
  });

  it("não sugere para produto cadastrado hoje", () => {
    // Bug: abria a sugestão dizendo que já havia nivelamento cobrindo até hoje.
    const createdToday = product("2026-12-15T13:00:00.000Z");
    assert.equal(shouldSuggestCostLeveling(createdToday, ["unitCostNf"], NOW), false);
  });

  it("sugere quando o custo de um produto de dias anteriores muda", () => {
    const older = product("2026-12-14T15:00:00.000Z");
    assert.equal(shouldSuggestCostLeveling(older, ["unitCostNf"], NOW), true);
  });

  it("conta o dia no fuso de São Paulo, não em UTC", () => {
    // 01:00 UTC de 15/12 ainda é 22:00 de 14/12 em São Paulo: dia anterior.
    const lateYesterday = product("2026-12-15T01:00:00.000Z");
    assert.equal(shouldSuggestCostLeveling(lateYesterday, ["extraCosts"], NOW), true);
  });

  it("não sugere quando nenhum campo de custo mudou", () => {
    const older = product("2026-11-01T12:00:00.000Z");
    assert.equal(shouldSuggestCostLeveling(older, [], NOW), false);
  });
});
