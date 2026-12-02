import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import type { ReactElement } from "react";
import { within } from "@testing-library/dom";
import { DailySalesChart } from "@/components/items/DailySalesChart";
import { ItemCatalogCard } from "@/components/items/ItemCatalogCard";
import { ItemMarginCard } from "@/components/items/ItemMarginCard";
import { ItemPrice } from "@/components/items/ItemPrice";
import { ItemSalesPanel } from "@/components/items/ItemSalesPanel";
import { ItemStockCard } from "@/components/items/ItemStockCard";
import type { ItemMarginData, ItemStockData } from "@/lib/items/item-detail-data";
import type { ListingSales } from "@/lib/items/listing-sales";
import { act, renderIntoDocument } from "@/test-setup/render";

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

function render(element: ReactElement) {
  const view = renderIntoDocument(element);
  cleanup = view.unmount;
  // "R$ 10" usa espaço que não quebra: normaliza para comparar texto.
  const text = () => (view.container.textContent ?? "").replace(/\s/g, " ");
  return { ...within(view.container), text };
}

const DAYS = [
  { ymd: "2026-11-30", revenue: 100, units: 1 },
  { ymd: "2026-12-01", revenue: 300, units: 3 },
];

describe("DailySalesChart", () => {
  it("starts on the best day and reads the others with the arrow keys", () => {
    const screen = render(<DailySalesChart days={DAYS} />);
    assert.match(screen.text(), /Melhor dia: 01\/12 R\$ 300 · 3 unidades/);

    const chart = screen.getByRole("group", { name: /Faturamento por dia/ });
    act(() => {
      chart.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    });
    assert.match(screen.text(), /30\/11 R\$ 100 · 1 unidade/);
  });
});

describe("ItemSalesPanel", () => {
  const sales: ListingSales = {
    periodStart: "2026-11-30",
    periodEnd: "2026-12-01",
    revenue: 400,
    units: 4,
    previousRevenue: 200,
    days: DAYS,
  };

  it("shows revenue, pace and the change against the previous period", () => {
    const screen = render(<ItemSalesPanel sales={sales} optionCount={2} soldTotal={1500} />);
    assert.match(screen.text(), /R\$ 400Subiu 100%/);
    assert.ok(screen.getByText("Soma as 2 opções de venda do produto"));
    assert.ok(screen.getByText("1.500"));
  });

  it("says plainly that nothing was sold", () => {
    const empty = { ...sales, revenue: 0, units: 0, days: DAYS.map((d) => ({ ...d, revenue: 0, units: 0 })) };
    const screen = render(<ItemSalesPanel sales={empty} optionCount={1} soldTotal={0} />);
    assert.ok(screen.getByText(/Nenhuma venda nos últimos/));
  });
});

describe("ItemPrice", () => {
  it("shows the discount only when there is a promotion", () => {
    const screen = render(<ItemPrice salePrice={80} regularPrice={100} pmaPrice={90} />);
    assert.ok(screen.getByText("20% de desconto"));
    assert.match(screen.text(), /Abaixo do PMA de R\$ 90,00/);
  });
});

describe("ItemMarginCard", () => {
  const margin: ItemMarginData = {
    salePrice: 100,
    regularPrice: null,
    pmaPrice: null,
    split: {
      salePrice: 100,
      parts: [
        { key: "productCost", label: "Custo do produto", value: 60 },
        { key: "tax", label: "Imposto", value: -2 },
      ],
      leftover: 42,
      leftoverPercent: 42,
      includesAds: false,
    },
    issues: [],
  };

  it("says how much is left of each sale and where the rest goes", () => {
    const screen = render(<ItemMarginCard margin={margin} />);
    assert.match(screen.text(), /R\$ 42,0042% do preço, antes de ADS/);
    assert.match(screen.text(), /Custo do produto-R\$ 60,00/);
    assert.match(screen.text(), /Imposto \(crédito\)R\$ 2,00/);
    assert.ok(screen.getByText("Fica com você"));
  });

  it("explains what is missing and where to fix it", () => {
    const screen = render(
      <ItemMarginCard
        margin={{
          ...margin,
          split: null,
          issues: [
            {
              key: "missing_cost",
              severity: "blocker",
              title: "Sem custo cadastrado",
              detail: "Preencha o custo.",
              action: { label: "Cadastrar custo", href: "/dashboard/produtos" },
            },
          ],
        }}
      />,
    );
    assert.equal(
      screen.getByRole("link", { name: "Cadastrar custo" }).getAttribute("href"),
      "/dashboard/produtos",
    );
  });
});

describe("ItemStockCard", () => {
  const stock: ItemStockData = {
    mlStock: 30,
    warehouseStock: 10,
    totalStock: 40,
    purchaseLeadDays: 7,
    windowDays: 14,
    unitsInWindow: 28,
    plan: {
      stockWillLast: "20 dias",
      searchStartsOn: "08 de dez. de 2026",
      activeStockOn: "21 de dez. de 2026",
      purchaseStartsOn: "01 de dez. de 2026",
      searchIsOverdue: false,
      purchaseIsOverdue: true,
      searchStartsAtMs: 0,
      purchaseStartsAtMs: 0,
      needsSchedulingAttention: false,
      needsPurchaseAttention: true,
      tooltips: { stockWillLast: "", search: "", activeStock: "", purchase: "" },
    },
    warehouseNotes: null,
    openCycle: { kind: "purchase", columnLabel: "Cotado" },
  };

  it("shows how long it lasts, the dates to act and what is late", () => {
    const screen = render(<ItemStockCard stock={stock} optionCount={1} />);
    assert.ok(screen.getByText("20 dias"));
    assert.ok(screen.getByText("no ritmo de venda dos últimos 14 dias"));
    const [buy] = screen.getAllByRole("listitem");
    assert.match(buy?.textContent ?? "", /Comprar até.*Atrasado/);
    assert.equal(screen.getAllByText("Atrasado").length, 1);
    assert.ok(screen.getByRole("link", { name: /Compra em andamento: Cotado/ }));
  });

  it("does not repeat the date when the product has no purchase lead time", () => {
    const screen = render(
      <ItemStockCard stock={{ ...stock, purchaseLeadDays: 0 }} optionCount={1} />,
    );
    assert.equal(screen.queryByText("Comprar até"), null);
  });

  it("says when there is no stock", () => {
    const screen = render(
      <ItemStockCard
        stock={{ ...stock, mlStock: 0, warehouseStock: 0, totalStock: 0 }}
        optionCount={1}
      />,
    );
    assert.ok(screen.getByText("Zerado"));
  });
});

describe("ItemCatalogCard", () => {
  it("turns the price gap into what to do", () => {
    const screen = render(
      <ItemCatalogCard
        itemId="MLB1"
        catalog={{ status: "losing", sellerPrice: 100, priceToWin: 96, polledAt: null }}
      />,
    );
    assert.match(screen.text(), /Baixe R\$ 4,00 para ganhar a vitrine/);
  });
});
