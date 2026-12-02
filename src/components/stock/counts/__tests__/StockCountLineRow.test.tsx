import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { within } from "@testing-library/dom";
import { StockCountLineRow, type CountLineShown } from "@/components/stock/counts/StockCountLineRow";
import type { CountLineSaveState } from "@/components/stock/counts/use-stock-count-autosave";
import { act, renderIntoDocument } from "@/test-setup/render";

const LINE: CountLineShown = {
  stockItemId: "a",
  position: 1,
  title: "Caneca azul",
  sku: "CAN-1",
  supplierName: "Fornecedor A",
  expectedOwnQty: 12,
  pendingShipmentQty: 0,
  countedQty: 12,
  countedAt: "2026-12-01T17:32:00.000Z",
  inTransitQty: null,
  note: null,
  unitCost: null,
  adjustmentQty: null,
  expectedAtCountQty: null,
  salesSinceOpening: 0,
  changedSinceOpening: false,
  depositNow: null,
  expected: 12,
  diff: 0,
  settlesAtApproval: false,
  counted: 12,
  value: null,
};

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

function render({
  saveState = "saved",
  editable = true,
  line = LINE,
}: { saveState?: CountLineSaveState; editable?: boolean; line?: CountLineShown } = {}) {
  const handlers = { onSaveNow: mock.fn(), onRecount: mock.fn(), onEnter: mock.fn() };
  const view = renderIntoDocument(
    <table>
      <tbody>
        <StockCountLineRow
          line={line}
          draft={{ counted: line.counted == null ? "" : String(line.counted), inTransit: "", note: "" }}
          status={editable ? "counting" : "approved"}
          editable={editable}
          saveState={saveState}
          onEdit={() => {}}
          registerInput={() => {}}
          {...handlers}
        />
      </tbody>
    </table>,
  );
  cleanup = view.unmount;
  return { screen: within(view.container), ...handlers };
}

describe("StockCountLineRow", () => {
  it("shows salvando… until the first count time arrives", () => {
    const { screen } = render({ saveState: "saving", line: { ...LINE, countedAt: null } });
    assert.ok(screen.getByText("salvando…"));
    assert.equal(screen.queryByRole("button", { name: /Recontar/ }), null);
  });

  it("keeps showing the saved time while a correction is saved, since the time does not change", () => {
    const { screen } = render({ saveState: "saving" });
    assert.equal(screen.queryByText("salvando…"), null);
    assert.ok(screen.getByText(/^às \d{2}:\d{2}$/));
  });

  it("shows the count time and a Recontar button once saved", () => {
    const { screen, onRecount } = render();
    assert.ok(screen.getByText(/^às \d{2}:\d{2}$/));
    act(() => {
      screen.getByRole("button", { name: "Recontar Caneca azul" }).click();
    });
    assert.equal(onRecount.mock.callCount(), 1);
  });

  it("says when the line did not save", () => {
    const { screen } = render({ saveState: "failed" });
    assert.ok(screen.getByText("não salvou"));
  });

  it("Enter saves right away and moves to the next product", () => {
    const { screen, onSaveNow, onEnter } = render();
    const input = screen.getByRole("spinbutton", { name: "Contado de Caneca azul" });
    act(() => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    assert.equal(onSaveNow.mock.callCount(), 1);
    assert.equal(onEnter.mock.callCount(), 1);
  });

  it("an approved count shows the time without Recontar", () => {
    const { screen } = render({ editable: false });
    assert.ok(screen.getByText(/^às \d{2}:\d{2}$/));
    assert.equal(screen.queryByRole("button", { name: /Recontar/ }), null);
  });
});
