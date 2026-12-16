import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSituationParam, productsPageHref } from "@/lib/products/product-list-url";

describe("parseSituationParam", () => {
  it("accepts known values and falls back to Ativos", () => {
    assert.equal(parseSituationParam("custo-pendente"), "custo-pendente");
    assert.equal(parseSituationParam(["sem-ncm", "inativos"]), "sem-ncm");
    assert.equal(parseSituationParam("qualquer"), "ativos");
    assert.equal(parseSituationParam(undefined), "ativos");
    assert.equal(parseSituationParam(null), "ativos");
  });
});

describe("productsPageHref", () => {
  it("adds the situation to the URL, except for the default", () => {
    assert.equal(productsPageHref("custo-pendente"), "/dashboard/produtos?situacao=custo-pendente");
    assert.equal(productsPageHref("ativos"), "/dashboard/produtos");
  });
});
