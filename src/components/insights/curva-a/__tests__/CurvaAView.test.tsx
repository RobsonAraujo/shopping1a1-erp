import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { within } from "@testing-library/dom";
import { CurvaAView } from "@/components/insights/curva-a/CurvaAView";
import type { CurvaAProductView, CurvaAView as ViewData } from "@/lib/insights/curva-a/curva-a-data";
import { act, renderIntoDocument } from "@/test-setup/render";

function product(overrides: Partial<CurvaAProductView> = {}): CurvaAProductView {
  return {
    mlItemId: "MLB1",
    title: "Cabo HDMI",
    sku: "CABO",
    imageUrl: null,
    revenue: 4000,
    units: 40,
    sharePercent: 40,
    previousRevenue: 2000,
    enteredCurve: false,
    trend: [1, 2, 3],
    stockUnits: 30,
    daysOfStock: 22,
    moneyToReserve: 500,
    notice: null,
    ...overrides,
  };
}

function viewData(overrides: Partial<ViewData> = {}): ViewData {
  return {
    periodStart: "2026-11-02",
    periodEnd: "2026-12-01",
    totalRevenue: 10_000,
    curveRevenue: 8_200,
    sellingCount: 10,
    curveCount: 2,
    hasPrevious: true,
    products: [product(), product({ mlItemId: "MLB2", title: "Suporte de TV" })],
    leftCurve: [],
    reserve: { total: 1000, missingStock: 0, missingCost: 0 },
    ...overrides,
  };
}

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

function render(data: ViewData) {
  const view = renderIntoDocument(<CurvaAView view={data} />);
  cleanup = view.unmount;
  return { ...within(view.container), text: view.container.textContent ?? "" };
}

describe("CurvaAView", () => {
  it("opens with how many products sustain the store", () => {
    const screen = render(viewData());
    assert.ok(screen.getByRole("heading", { name: "2 produtos fazem 82% do seu faturamento" }));
    assert.ok(screen.getByText("Os outros 8 produtos"));
  });

  it("speaks in the singular for one product", () => {
    const screen = render(viewData({ curveCount: 1, products: [product()] }));
    assert.ok(screen.getByRole("heading", { name: "1 produto faz 82% do seu faturamento" }));
  });

  it("never says 100% while other products also sold", () => {
    const screen = render(viewData({ curveRevenue: 9_990 }));
    assert.ok(screen.getByRole("heading", { name: /fazem 99% do seu/ }));
  });

  it("keeps the ranking from the 4th place on in the list", () => {
    const products = Array.from({ length: 5 }, (_, index) =>
      product({ mlItemId: `MLB${index + 1}`, title: `Produto ${index + 1}` }),
    );
    const screen = render(viewData({ curveCount: 5, products }));
    assert.equal(screen.getAllByRole("link", { name: /^Produto \d$/ }).length, 5);
    const fifth = screen.getByRole("link", { name: "Produto 5" });
    assert.equal(fifth.getAttribute("href"), "/dashboard/anuncios/MLB5");
    assert.match(fifth.closest("li")?.textContent ?? "", /5º/);
  });

  it("says what the lack of stock costs", () => {
    const screen = render(
      viewData({
        products: [product({ stockUnits: 0, notice: { kind: "out_of_stock", lostPerDay: 1200 } })],
      }),
    );
    assert.match(screen.text, /Sem estoque: cerca de R\$\s1\.200 por dia parados/);
    assert.ok(screen.getByText("Zerado"));
  });

  it("says when the stock may end, how long restocking takes and, on demand, the sales pace behind it", async () => {
    const products = [0, 1, 5].map((daysOfStock) =>
      product({
        mlItemId: `MLB${daysOfStock}`,
        daysOfStock,
        notice: { kind: "low_stock", daysOfStock, leadTimeDays: 14 },
      }),
    );
    const screen = render(viewData({ curveCount: 3, products }));
    assert.ok(screen.getByText("Pode acabar hoje"));
    assert.ok(screen.getByText("Pode acabar amanhã"));
    assert.ok(screen.getByText("Pode acabar em 5 dias"));
    assert.equal(screen.getAllByText("Repor leva 14 dias").length, 3);

    const pace = /Pelo ritmo de venda dos últimos 30 dias/;
    assert.doesNotMatch(document.body.textContent ?? "", pace);
    const help = screen.getAllByRole("button", { name: "Como calculamos quando acaba" });
    assert.equal(help.length, 3);
    await act(async () => help[0]?.click());
    assert.match(document.body.textContent ?? "", pace);
  });

  it("shows a dash, never zero, when stock or cost is unknown", () => {
    const screen = render(
      viewData({
        products: [product({ stockUnits: null, daysOfStock: null, moneyToReserve: null })],
        reserve: { total: null, missingStock: 1, missingCost: 0 },
      }),
    );
    assert.equal(screen.getAllByText("—").length, 2);
    assert.equal(
      screen.getByRole("link", { name: "Abrir o Estoque" }).getAttribute("href"),
      "/dashboard/inventory",
    );
  });

  it("says there is nothing to reserve when the stock already covers the period", () => {
    const screen = render(viewData({ products: [product({ moneyToReserve: 0 })] }));
    assert.ok(screen.getByText("Nada agora"));
  });

  it("uses the large photo for the top 3 and the light one in the list", () => {
    const products = Array.from({ length: 4 }, (_, index) =>
      product({
        mlItemId: `MLB${index}`,
        imageUrl: `https://http2.mlstatic.com/D_${index}-MLA1_112025-I.jpg`,
      }),
    );
    const view = renderIntoDocument(<CurvaAView view={viewData({ curveCount: 4, products })} />);
    cleanup = view.unmount;
    const sources = [...view.container.querySelectorAll("img")].map((img) => img.src);
    assert.deepEqual(
      sources.map((src) => src.match(/-([A-Z])\.webp$/)?.[1]),
      ["F", "F", "F", "V"],
    );
  });

  it("lists who left the curve", () => {
    const screen = render(
      viewData({
        leftCurve: [
          {
            mlItemId: "MLB9",
            title: "Antena",
            sku: null,
            imageUrl: null,
            revenue: 100,
            previousRevenue: 1000,
          },
        ],
      }),
    );
    assert.ok(screen.getByRole("heading", { name: "Saíram da curva A" }));
    assert.ok(screen.getByRole("link", { name: "Antena" }));
  });

  it("explains an account without sales", () => {
    const screen = render(
      viewData({ products: [], curveCount: 0, sellingCount: 0, totalRevenue: 0, curveRevenue: 0 }),
    );
    assert.ok(screen.getByRole("heading", { name: "Nenhuma venda nos últimos 30 dias" }));
  });
});
