import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { act, renderIntoDocument, waitFor } from "@/test-setup/render";
import { FullShipmentsClient } from "@/components/envios-full/FullShipmentsClient";
import type { FullShipmentRecord } from "@/lib/envios-full/full-shipment";

const originalFetch = globalThis.fetch;
let requests: Array<{ url: string; method: string }> = [];

const shipment: FullShipmentRecord = {
  id: "ship_1",
  shippedAt: "2026-11-10",
  totalCost: 120,
  nonComplianceCost: 0,
  totalUnits: 10,
  costPerUnit: 12,
  source: "manual",
  mlInboundId: null,
  productCount: null,
  billingYear: null,
  billingMonth: null,
  mlChargeDetailId: null,
  notes: null,
  createdAt: "2026-11-10T00:00:00.000Z",
  updatedAt: "2026-11-10T00:00:00.000Z",
};

beforeEach(() => {
  requests = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), method: init?.method ?? "GET" });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function render() {
  return renderIntoDocument(
    <FullShipmentsClient
      initialShipments={[shipment]}
      initialYear={2026}
      initialMonth={11}
      initialImportedPeriods={[]}
    />,
  );
}

const confirmDialog = () => document.body.querySelector<HTMLElement>('[role="alertdialog"]');
const deleteRequests = () => requests.filter((r) => r.method === "DELETE");

/** O botão de excluir da linha da tabela (desktop: ícone com aria-label; mobile: texto). */
function rowDeleteButton(): HTMLButtonElement | undefined {
  return [...document.body.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) =>
      !confirmDialog()?.contains(b) &&
      (b.getAttribute("aria-label") === "Excluir envio" || b.textContent?.trim() === "Excluir"),
  );
}

function dialogButton(name: string): HTMLButtonElement | undefined {
  return [...(confirmDialog()?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(
    (b) => b.textContent?.trim() === name,
  );
}

describe("FullShipmentsClient: excluir envio", () => {
  it("pede confirmação antes e não exclui ao cancelar", async () => {
    const { unmount } = render();
    await act(async () => {
      rowDeleteButton()?.click();
    });
    const dialog = confirmDialog();
    assert.ok(dialog, "esperava o diálogo de confirmação");
    assert.match(dialog.textContent ?? "", /Excluir o envio de/);

    await act(async () => {
      dialogButton("Cancelar")?.click();
    });
    assert.equal(deleteRequests().length, 0);
    unmount();
  });

  it("exclui ao confirmar", async () => {
    const { unmount } = render();
    await act(async () => {
      rowDeleteButton()?.click();
    });
    await act(async () => {
      dialogButton("Excluir")?.click();
    });
    await waitFor(() => assert.equal(deleteRequests().length, 1));
    assert.match(deleteRequests()[0]?.url ?? "", /\/api\/full-shipments\/ship_1$/);
    unmount();
  });
});
