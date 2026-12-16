import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { screen, within } from "@testing-library/dom";
import { act, renderIntoDocument, waitFor } from "@/test-setup/render";
import { ProductsTableDesktop } from "@/components/products/products-table/ProductsTableDesktop";
import type { ProductsTableProps } from "@/components/products/products-table/types";
import type { ProductView } from "@/lib/products/product-data";

function product(overrides: Partial<ProductView> = {}): ProductView {
  return {
    mlItemId: "MLB1",
    sku: "FONE-BT",
    title: "Fone Bluetooth BT-200",
    ncm: "8518.30.00",
    unitCostNf: 50,
    purchaseIcmsPercent: 12,
    hasIcmsSt: true,
    purchaseCostWithSt: 55,
    ipiPercent: 0,
    extraCosts: 0,
    isMonophasic: false,
    saleIcmsPercent: 0,
    isImported: false,
    icmsIncentiveExcluded: false,
    pricingCost: 55,
    taxPercent: 9.25,
    taxPercentGeneratedAt: null,
    taxPercentYear: null,
    taxPercentMonth: null,
    taxPercentBasis: null,
    taxPercentPeriodFrom: null,
    taxPercentPeriodTo: null,
    pmaPrice: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    imageUrl: null,
    supplierId: "s1",
    supplierName: "Bravo Importações",
    active: true,
    needsCostReview: false,
    ...overrides,
  };
}

function props(overrides: Partial<ProductsTableProps> = {}): ProductsTableProps {
  return {
    loading: false,
    products: [product()],
    emptyMessage: "Nenhum produto ativo.",
    sort: { key: "sku", direction: "asc" },
    onSortChange: () => {},
    formatPricingCostExplainer: () => "custo",
    taxPercentExplainer: () => "imposto",
    showFiscalFlags: true,
    onEdit: () => {},
    onDelete: () => {},
    onToggleActive: () => {},
    onSyncSku: () => {},
    syncingSkuId: null,
    ...overrides,
  };
}

function click(element: Element) {
  act(() => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

describe("ProductsTableDesktop", () => {
  it("shows SKU, listing title, supplier and only the fiscal flags that apply", () => {
    const { container, unmount } = renderIntoDocument(<ProductsTableDesktop {...props()} />);
    const row = within(container).getAllByRole("row")[1];
    assert.ok(within(row).getByRole("link", { name: "FONE-BT" }));
    assert.match(row.textContent ?? "", /Fone Bluetooth BT-200/);
    assert.match(row.textContent ?? "", /Bravo Importações/);
    assert.match(row.textContent ?? "", /ICMS-ST/);
    assert.doesNotMatch(row.textContent ?? "", /Monofásico|Importado/);
    unmount();
  });

  it("opens the edit on a row click, but not from the SKU link or the ⋯ menu", async () => {
    const edited: string[] = [];
    const deleted: string[] = [];
    const { container, unmount } = renderIntoDocument(
      <ProductsTableDesktop
        {...props({
          onEdit: (p) => edited.push(p.mlItemId),
          onDelete: (id) => deleted.push(id),
        })}
      />,
    );
    const row = within(container).getAllByRole("row")[1];

    click(within(row).getByText("Bravo Importações"));
    assert.deepEqual(edited, ["MLB1"]);

    click(within(row).getByRole("link", { name: "FONE-BT" }));
    assert.deepEqual(edited, ["MLB1"]);

    click(within(row).getByRole("button", { name: "Mais ações de FONE-BT" }));
    await waitFor(() => {
      assert.ok(screen.getByRole("button", { name: /Remover cadastro/ }));
    });
    click(screen.getByRole("button", { name: /Remover cadastro/ }));
    assert.deepEqual(deleted, ["MLB1"]);
    // O clique no menu atravessa o portal até a linha no React: não pode editar.
    assert.deepEqual(edited, ["MLB1"]);
    unmount();
  });

  it("explains an empty list and offers to clear the filters", () => {
    let cleared = 0;
    const { container, unmount } = renderIntoDocument(
      <ProductsTableDesktop
        {...props({
          products: [],
          emptyMessage: "Nenhum produto com custo pendente.",
          onClearFilters: () => (cleared += 1),
        })}
      />,
    );
    assert.match(container.textContent ?? "", /Nenhum produto com custo pendente\./);
    click(within(container).getByRole("button", { name: "Limpar filtros" }));
    assert.equal(cleared, 1);
    unmount();
  });
});
