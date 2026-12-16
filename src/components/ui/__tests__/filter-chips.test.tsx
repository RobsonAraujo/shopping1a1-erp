import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { within } from "@testing-library/dom";
import { act, renderIntoDocument } from "@/test-setup/render";
import { FilterChips } from "../filter-chips";

type Filter = "all" | "late";

function click(element: Element) {
  act(() => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

describe("FilterChips", () => {
  it("marks only the selected chip as pressed and shows each count", () => {
    const { container, unmount } = renderIntoDocument(
      <FilterChips<Filter>
        ariaLabel="Filtrar pedidos"
        value="late"
        onValueChange={() => {}}
        chips={[
          { id: "all", label: "Todos", count: 1234 },
          { id: "late", label: "Atrasados", count: 3, tone: "danger" },
        ]}
      />,
    );
    const group = within(container).getByRole("group", { name: "Filtrar pedidos" });
    const late = within(group).getByRole("button", { name: /Atrasados/ });
    const all = within(group).getByRole("button", { name: /Todos/ });
    assert.equal(late.getAttribute("aria-pressed"), "true");
    assert.equal(all.getAttribute("aria-pressed"), "false");
    assert.match(all.textContent ?? "", /1\.234/);
    unmount();
  });

  it("reports the clicked chip", () => {
    let picked: Filter | null = null;
    const { container, unmount } = renderIntoDocument(
      <FilterChips<Filter>
        ariaLabel="Filtrar pedidos"
        value="all"
        onValueChange={(value) => {
          picked = value;
        }}
        chips={[
          { id: "all", label: "Todos", count: 2 },
          { id: "late", label: "Atrasados", count: 1, tone: "danger" },
        ]}
      />,
    );
    click(within(container).getByRole("button", { name: /Atrasados/ }));
    assert.equal(picked, "late");
    unmount();
  });
});
