import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { within } from "@testing-library/dom";
import { MarginCostSection } from "@/components/lucratividade/detail-sheet/MarginCostSection";
import { renderIntoDocument } from "@/test-setup/render";

const baseRow = {
  mlItemId: "MLB1",
  sku: "SKU-A",
  isKitComposition: false,
  kitComponents: null,
  productCost: 13,
  extraCosts: 1,
  taxRatePercent: 9.25,
  periodUnitsSold: 40,
  periodLeveledUnits: 10,
};

describe("MarginCostSection", () => {
  it("shows the average cost of the period's sales when a DRE leveling was used", () => {
    const { container, unmount } = renderIntoDocument(
      <MarginCostSection row={baseRow} isSimulation={false} />,
    );
    const view = within(container);
    assert.ok(view.getByRole("textbox", { name: "Custo médio das vendas" }));
    assert.ok(view.getByText("Custos das vendas"));
    assert.ok(
      view.getByText(
        "10 de 40 un. com o custo do nivelamento do DRE (época da venda); as demais, com o cadastro atual.",
      ),
    );
    unmount();
  });

  it("keeps the cadastro labels when no leveling covers the sales", () => {
    const { container, unmount } = renderIntoDocument(
      <MarginCostSection row={{ ...baseRow, periodLeveledUnits: 0 }} isSimulation={false} />,
    );
    const view = within(container);
    assert.ok(view.getByRole("textbox", { name: "Custo de precificação" }));
    assert.ok(view.getByText("Custos do cadastro"));
    assert.equal(view.queryByText(/nivelamento do DRE/), null);
    unmount();
  });

  it("keeps the cadastro labels in the simulation (today's price)", () => {
    const { container, unmount } = renderIntoDocument(
      <MarginCostSection row={baseRow} isSimulation />,
    );
    const view = within(container);
    assert.ok(view.getByRole("textbox", { name: "Custo de precificação" }));
    assert.equal(view.queryByRole("textbox", { name: "Custo médio das vendas" }), null);
    unmount();
  });
});
