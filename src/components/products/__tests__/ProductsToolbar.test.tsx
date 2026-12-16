import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { screen, within } from "@testing-library/dom";
import { act, renderIntoDocument, waitFor } from "@/test-setup/render";
import { ProductsToolbar } from "@/components/products/list/ProductsToolbar";
import { useProductListFilters } from "@/components/products/list/use-product-list-filters";
import type {
  ProductListItem,
  ProductSituation,
} from "@/lib/products/product-list-filters";

function product(overrides: Partial<ProductListItem>): ProductListItem {
  return {
    mlItemId: "MLB0",
    sku: "SKU",
    title: null,
    ncm: "8518.30.00",
    active: true,
    needsCostReview: false,
    taxPercent: 9.25,
    supplierId: null,
    supplierName: null,
    hasIcmsSt: false,
    isMonophasic: false,
    isImported: false,
    icmsIncentiveExcluded: false,
    ...overrides,
  };
}

const PRODUCTS: ProductListItem[] = [
  product({ mlItemId: "MLB1", sku: "FONE", supplierId: "s1", supplierName: "Açúcar" }),
  product({ mlItemId: "MLB2", sku: "CABO", needsCostReview: true, supplierId: "s2", supplierName: "Bravo" }),
  product({ mlItemId: "MLB3", sku: "MOUSE", taxPercent: null, supplierId: "s2", supplierName: "Bravo" }),
  product({ mlItemId: "MLB4", sku: "CAPA", active: false }),
];

const NO_INCENTIVES: ReadonlySet<string> = new Set();

function Harness({
  showTaxGap = true,
  initialSituation = "ativos",
}: {
  showTaxGap?: boolean;
  initialSituation?: ProductSituation;
}) {
  const list = useProductListFilters({
    products: PRODUCTS,
    initialSituation,
    showTaxGap,
    incentiveNcms: NO_INCENTIVES,
  });
  return (
    <div>
      <ProductsToolbar list={list} showFiscal={showTaxGap} />
      <ul aria-label="Produtos">
        {list.filtered.map((p) => (
          <li key={p.mlItemId}>{p.sku}</li>
        ))}
      </ul>
      {list.filtered.length === 0 ? <p>{list.emptyMessage}</p> : null}
    </div>
  );
}

function click(element: Element) {
  act(() => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

function shownSkus(container: HTMLElement): string[] {
  const list = within(container).getByRole("list", { name: "Produtos" });
  return within(list).queryAllByRole("listitem").map((item) => item.textContent ?? "");
}

function chipNames(container: HTMLElement): string[] {
  const group = within(container).getByRole("group", { name: "Situação do cadastro" });
  return within(group)
    .getAllByRole("button")
    .map((chip) => (chip.textContent ?? "").replace(/\d+$/, "").trim());
}

describe("ProductsToolbar", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/dashboard/produtos");
  });

  it("shows situation chips with counts and hides zeroed pending chips", () => {
    const { container, unmount } = renderIntoDocument(<Harness />);
    assert.deepEqual(chipNames(container), ["Ativos", "Custo pendente", "Sem imposto", "Inativos"]);
    assert.deepEqual(shownSkus(container), ["FONE", "CABO", "MOUSE"]);
    assert.match(container.textContent ?? "", /3 de 4 produtos/);
    unmount();
  });

  it("filters by situation, writes it to the URL and clears back", () => {
    window.history.replaceState(null, "", "/dashboard/produtos");
    const { container, unmount } = renderIntoDocument(<Harness />);
    click(within(container).getByRole("button", { name: /Custo pendente/ }));
    assert.deepEqual(shownSkus(container), ["CABO"]);
    assert.equal(window.location.search, "?situacao=custo-pendente");

    click(within(container).getByRole("button", { name: "Limpar filtros" }));
    assert.deepEqual(shownSkus(container), ["FONE", "CABO", "MOUSE"]);
    assert.equal(window.location.search, "");
    assert.equal(within(container).queryByRole("button", { name: "Limpar filtros" }), null);
    unmount();
  });

  it("filters by supplier and explains an empty result", async () => {
    const { container, unmount } = renderIntoDocument(<Harness initialSituation="inativos" />);
    assert.deepEqual(shownSkus(container), ["CAPA"]);

    click(within(container).getByRole("combobox", { name: "Fornecedor" }));
    await waitFor(() => {
      assert.ok(screen.getByRole("option", { name: "Bravo (0)" }));
    });
    click(screen.getByRole("option", { name: "Bravo (0)" }));

    assert.deepEqual(shownSkus(container), []);
    assert.match(container.textContent ?? "", /Nenhum produto inativo do fornecedor Bravo\./);
    unmount();
  });

  it("hides the tax gap chip and the fiscal filter in the Simples", () => {
    const { container, unmount } = renderIntoDocument(
      <Harness showTaxGap={false} initialSituation="sem-imposto" />,
    );
    // Um link antigo com ?situacao=sem-imposto cai em "Ativos".
    assert.deepEqual(chipNames(container), ["Ativos", "Custo pendente", "Inativos"]);
    assert.equal(
      within(container).getByRole("button", { name: /Ativos/ }).getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(within(container).queryByRole("combobox", { name: "Filtro fiscal" }), null);
    unmount();
  });
});
