import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_SUPPLIERS,
  DEFAULT_PRODUCT_LIST_FILTERS,
  countBySituation,
  emptyProductListMessage,
  filterProducts,
  hasActiveFilters,
  matchesFiscal,
  matchesSituation,
  supplierFilterOptions,
  visibleSituations,
  type ProductListContext,
  type ProductListFilters,
  type ProductListItem,
} from "@/lib/products/product-list-filters";

function product(overrides: Partial<ProductListItem> = {}): ProductListItem {
  return {
    mlItemId: "MLB1",
    sku: "SKU-1",
    title: "Fone Bluetooth",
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
    options: undefined,
    ...overrides,
  };
}

const NO_INCENTIVES: ProductListContext = { incentiveNcms: new Set() };

function filters(overrides: Partial<ProductListFilters> = {}): ProductListFilters {
  return { ...DEFAULT_PRODUCT_LIST_FILTERS, ...overrides };
}

describe("matchesSituation", () => {
  it("counts pending situations only among active products", () => {
    const inactivePending = product({ active: false, needsCostReview: true, ncm: null });
    assert.equal(matchesSituation(inactivePending, "custo-pendente"), false);
    assert.equal(matchesSituation(inactivePending, "sem-ncm"), false);
    assert.equal(matchesSituation(inactivePending, "inativos"), true);
    assert.equal(matchesSituation(inactivePending, "ativos"), false);
  });

  it("treats a blank NCM as missing and a null tax as missing", () => {
    assert.equal(matchesSituation(product({ ncm: "  " }), "sem-ncm"), true);
    assert.equal(matchesSituation(product({ ncm: "8518.30.00" }), "sem-ncm"), false);
    assert.equal(matchesSituation(product({ taxPercent: null }), "sem-imposto"), true);
    // Imposto negativo (crédito de ST) é um valor, não uma falta.
    assert.equal(matchesSituation(product({ taxPercent: -2 }), "sem-imposto"), false);
  });

  it("uses needsCostReview for pending cost, like the row badge", () => {
    assert.equal(matchesSituation(product({ needsCostReview: true }), "custo-pendente"), true);
    assert.equal(matchesSituation(product(), "custo-pendente"), false);
  });
});

describe("matchesFiscal", () => {
  it("matches each fiscal flag", () => {
    assert.equal(matchesFiscal(product({ hasIcmsSt: true }), "icms-st", NO_INCENTIVES), true);
    assert.equal(matchesFiscal(product(), "icms-st", NO_INCENTIVES), false);
    assert.equal(matchesFiscal(product({ isMonophasic: true }), "monofasico", NO_INCENTIVES), true);
    assert.equal(matchesFiscal(product({ isImported: true }), "importado", NO_INCENTIVES), true);
    assert.equal(matchesFiscal(product(), "todos", NO_INCENTIVES), true);
  });

  it("matches the ICMS incentive by normalized NCM, unless the product opted out", () => {
    const context: ProductListContext = { incentiveNcms: new Set(["85183000"]) };
    assert.equal(matchesFiscal(product({ ncm: "8518.30.00" }), "incentivo", context), true);
    assert.equal(
      matchesFiscal(product({ ncm: "8518.30.00", icmsIncentiveExcluded: true }), "incentivo", context),
      false,
    );
    assert.equal(matchesFiscal(product({ ncm: "3926.90.90" }), "incentivo", context), false);
    assert.equal(matchesFiscal(product({ ncm: null }), "incentivo", context), false);
  });
});

describe("filterProducts", () => {
  const list = [
    product({ mlItemId: "MLB1", sku: "FONE", supplierId: "s1", supplierName: "Açúcar Distribuidora" }),
    product({ mlItemId: "MLB2", sku: "MOUSE", title: "Mouse sem fio", supplierId: "s2", supplierName: "Bravo", hasIcmsSt: true }),
    product({ mlItemId: "MLB3", sku: "CABO", needsCostReview: true, supplierId: "s2", supplierName: "Bravo" }),
    product({ mlItemId: "MLB4", sku: "CAPA", active: false, supplierId: "s1", supplierName: "Açúcar Distribuidora" }),
  ];

  it("combines situation, supplier and fiscal filters", () => {
    const ids = (f: ProductListFilters) =>
      filterProducts(list, f, NO_INCENTIVES).map((p) => p.mlItemId);
    assert.deepEqual(ids(filters()), ["MLB1", "MLB2", "MLB3"]);
    assert.deepEqual(ids(filters({ supplierId: "s2" })), ["MLB2", "MLB3"]);
    assert.deepEqual(ids(filters({ supplierId: "s2", fiscal: "icms-st" })), ["MLB2"]);
    assert.deepEqual(ids(filters({ situation: "custo-pendente", supplierId: "s1" })), []);
    assert.deepEqual(ids(filters({ situation: "inativos" })), ["MLB4"]);
  });

  it("searches by title, supplier name and option MLBs", () => {
    const withOption = [
      ...list,
      product({
        mlItemId: "MLB5",
        sku: "KIT",
        options: [
          {
            mlItemId: "MLB999",
            listingTypeId: "gold_pro",
            catalogListing: false,
            mlStatus: "active",
            registered: false,
            pendingCost: false,
            isPrincipal: false,
          },
        ],
      }),
    ];
    const ids = (query: string) =>
      filterProducts(withOption, filters({ query }), NO_INCENTIVES).map((p) => p.mlItemId);
    assert.deepEqual(ids("sem fio"), ["MLB2"]);
    assert.deepEqual(ids("bravo"), ["MLB2", "MLB3"]);
    assert.deepEqual(ids("MLB999"), ["MLB5"]);
  });
});

describe("countBySituation", () => {
  it("counts each situation with the other filters applied", () => {
    const list = [
      product({ mlItemId: "A", supplierId: "s1", supplierName: "S1", needsCostReview: true }),
      product({ mlItemId: "B", supplierId: "s2", supplierName: "S2", needsCostReview: true, ncm: null }),
      product({ mlItemId: "C", supplierId: "s1", supplierName: "S1", active: false }),
    ];
    const all = countBySituation(list, filters(), NO_INCENTIVES);
    assert.equal(all.ativos, 2);
    assert.equal(all["custo-pendente"], 2);
    assert.equal(all["sem-ncm"], 1);
    assert.equal(all.inativos, 1);

    // O chip ligado não muda a contagem dos outros chips.
    const bySupplier = countBySituation(
      list,
      filters({ situation: "custo-pendente", supplierId: "s1" }),
      NO_INCENTIVES,
    );
    assert.equal(bySupplier.ativos, 1);
    assert.equal(bySupplier["custo-pendente"], 1);
    assert.equal(bySupplier["sem-ncm"], 0);
    assert.equal(bySupplier.inativos, 1);
  });
});

describe("visibleSituations", () => {
  const counts = { ativos: 10, "custo-pendente": 0, "sem-ncm": 2, "sem-imposto": 3, inativos: 0 };

  it("hides zero-count pending chips and the tax chip when it does not apply", () => {
    assert.deepEqual(visibleSituations(counts, { selected: "ativos", showTaxGap: true }), [
      "ativos",
      "sem-ncm",
      "sem-imposto",
    ]);
    assert.deepEqual(visibleSituations(counts, { selected: "ativos", showTaxGap: false }), [
      "ativos",
      "sem-ncm",
    ]);
  });

  it("keeps the selected chip even when it reaches zero", () => {
    assert.deepEqual(
      visibleSituations(counts, { selected: "custo-pendente", showTaxGap: false }),
      ["ativos", "custo-pendente", "sem-ncm"],
    );
  });
});

describe("supplierFilterOptions", () => {
  it("lists suppliers alphabetically with counts under the other filters", () => {
    const list = [
      product({ mlItemId: "A", supplierId: "s2", supplierName: "Bravo" }),
      product({ mlItemId: "B", supplierId: "s1", supplierName: "Açúcar" }),
      product({ mlItemId: "C", supplierId: "s1", supplierName: "Açúcar", active: false }),
      product({ mlItemId: "D" }),
    ];
    assert.deepEqual(supplierFilterOptions(list, filters(), NO_INCENTIVES), [
      { value: ALL_SUPPLIERS, label: "Todos os fornecedores" },
      { value: "s1", label: "Açúcar (1)" },
      { value: "s2", label: "Bravo (1)" },
    ]);
    // Um fornecedor sem produto no filtro atual continua na lista, com zero.
    assert.deepEqual(
      supplierFilterOptions(list, filters({ situation: "inativos", supplierId: "s1" }), NO_INCENTIVES),
      [
        { value: ALL_SUPPLIERS, label: "Todos os fornecedores" },
        { value: "s1", label: "Açúcar (1)" },
        { value: "s2", label: "Bravo (0)" },
      ],
    );
  });
});

describe("hasActiveFilters", () => {
  it("is false only for the defaults", () => {
    assert.equal(hasActiveFilters(filters()), false);
    assert.equal(hasActiveFilters(filters({ query: "  " })), false);
    assert.equal(hasActiveFilters(filters({ situation: "inativos" })), true);
    assert.equal(hasActiveFilters(filters({ supplierId: "s1" })), true);
    assert.equal(hasActiveFilters(filters({ fiscal: "importado" })), true);
    assert.equal(hasActiveFilters(filters({ query: "fone" })), true);
  });
});

describe("emptyProductListMessage", () => {
  it("explains an empty catalog", () => {
    assert.equal(
      emptyProductListMessage(filters(), { totalProducts: 0, supplierName: null }),
      "Nenhum produto cadastrado. Importe os anúncios ou crie um novo.",
    );
  });

  it("names every filter that is on", () => {
    assert.equal(
      emptyProductListMessage(
        filters({ situation: "custo-pendente", fiscal: "icms-st", query: " cabo " }),
        { totalProducts: 5, supplierName: "Bravo" },
      ),
      'Nenhum produto com custo pendente do fornecedor Bravo com ICMS-ST para "cabo".',
    );
    assert.equal(
      emptyProductListMessage(filters(), { totalProducts: 5, supplierName: null }),
      "Nenhum produto ativo.",
    );
  });
});
