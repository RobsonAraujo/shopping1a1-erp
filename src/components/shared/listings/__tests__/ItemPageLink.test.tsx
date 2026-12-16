import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { within } from "@testing-library/dom";
import { ItemPageLink, MercadoLivreIconLink } from "../ItemPageLink";
import { renderIntoDocument } from "@/test-setup/render";

describe("ItemPageLink", () => {
  it("abre a página do anúncio na Maipo, na mesma aba", () => {
    const { container, unmount } = renderIntoDocument(
      <ItemPageLink mlItemId="MLB5713296080">Furadeira</ItemPageLink>,
    );
    const link = within(container).getByRole("link", { name: "Furadeira" });
    assert.equal(link.getAttribute("href"), "/dashboard/anuncios/MLB5713296080");
    assert.equal(link.getAttribute("target"), null);
    unmount();
  });
});

describe("MercadoLivreIconLink", () => {
  it("abre o anúncio no ML em outra aba, com nome para o leitor de tela", () => {
    const { container, unmount } = renderIntoDocument(
      <MercadoLivreIconLink href="https://produto.mercadolivre.com.br/MLB-1" title="Furadeira" />,
    );
    const link = within(container).getByRole("link", { name: "Ver Furadeira no Mercado Livre" });
    assert.equal(link.getAttribute("href"), "https://produto.mercadolivre.com.br/MLB-1");
    assert.equal(link.getAttribute("target"), "_blank");
    unmount();
  });
});
