import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderIntoDocument } from "@/test-setup/render";
import { dreTable, switchLayout, text, yearView } from "./dre-table-test-utils";

describe("DreYearTable — visão inicial", () => {
  it("abre em Comparar meses, com o botão dele em primeiro", async () => {
    const view = renderIntoDocument(dreTable({ data: yearView() }));

    const toggles = [...view.container.querySelectorAll("button")]
      .map((button) => text(button).trim())
      .filter((label) => label === "Comparar meses" || label === "Demonstrativo");
    assert.deepEqual(toggles, ["Comparar meses", "Demonstrativo"]);
    assert.ok(view.container.querySelector("table"), "tabela dos 12 meses na tela");

    await switchLayout(view.container, "Demonstrativo");
    assert.equal(view.container.querySelector("table"), null);
    view.unmount();
  });
});
