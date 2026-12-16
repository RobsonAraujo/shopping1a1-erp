import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { itemPageHref } from "../item-page-href";

describe("itemPageHref", () => {
  it("aponta para a página do anúncio pelo código do ML", () => {
    assert.equal(itemPageHref("MLB5713296080"), "/dashboard/anuncios/MLB5713296080");
  });

  it("escapa o que não é código de anúncio", () => {
    assert.equal(itemPageHref("MLB1/../x"), "/dashboard/anuncios/MLB1%2F..%2Fx");
  });
});
