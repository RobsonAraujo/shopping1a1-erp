/**
 * Teste de referência do núcleo financeiro: o valor esperado só muda com
 * aprovação registrada em docs/CORE_BUSINESS_RULES.md (histórico da regra).
 * `DIV-xx` = comportamento atual travado enquanto a divergência espera decisão.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyDreIncludeCancelledView,
  computeDreTotals,
  mlDifalCountsAsFee,
  percentOfRevenue,
} from "@/lib/dre/dre-calculations";
import { computeDreSalesTax, type DreTaxLine, type DreTaxRates } from "@/lib/dre/dre-sales-tax";
import { aggregateReconciliationRows } from "@/lib/dre/reconciliation/aggregate";
import type { ParsedFeeDetail, ReconciliationRow } from "@/lib/dre/reconciliation/types";
import {
  applyBillingLineAmount,
  classifyMlBillingEntry,
} from "@/lib/mercadolibre/billing-shared";

const ZERO_LINES = {
  revenueMl: 0,
  cancelledSalesMl: 0,
  saleFeeMl: 0,
  partialReturnsMl: 0,
  returnFeeMl: 0,
  specialFeesMl: 0,
  productCostErp: 0,
  taxErp: 0,
  sellerShippingMl: 0,
  fullShippingMl: 0,
  fullStorageMl: 0,
  fullNonComplianceMl: 0,
  minhaPaginaMl: 0,
  affiliateFeeMl: 0,
};

function fee(name: string, netAmount: number): ParsedFeeDetail {
  return { feeId: name, name, grossAmount: netAmount, discountAmount: 0, netAmount, postpaid: true };
}

function sheetRow(overrides: Partial<ReconciliationRow>): ReconciliationRow {
  return {
    rowIndex: 4,
    operationDate: null,
    operationId: "op-1",
    operationType: "Venda",
    operationStatus: "Pago",
    saleDate: null,
    itemId: "MLB1",
    itemTitle: "Produto",
    sku: "SKU-1",
    category: null,
    listingType: null,
    quantity: 1,
    itemValue: 100,
    mlRebate: 0,
    sellerDiscount: 0,
    buyerPaidShipping: 0,
    buyerInstallmentFee: 0,
    grossValue: 100,
    mlBuyerBenefits: 0,
    totalFees: 0,
    totalPostpaidFees: 0,
    netAfterFees: 100,
    feeDetails: [],
    feeDetailsRaw: null,
    shipmentId: null,
    packageId: null,
    shippingMethod: null,
    shippingGross: null,
    shippingDiscount: null,
    sellerPaidShipping: null,
    billingPeriod: "2026-10",
    closingDate: null,
    dueDate: null,
    paymentDetails: null,
    paymentDetailsRaw: null,
    raw: {},
    ...overrides,
  };
}

function taxRates(overrides: Partial<DreTaxRates> = {}): DreTaxRates {
  return {
    year: 2026,
    month: 9,
    regime: "LUCRO_REAL",
    simplesRatePercent: null,
    byMlItemId: new Map([
      ["MLB1", { ratePercent: 10, year: 2026, month: 9 }],
      ["MLB2", { ratePercent: -2, year: 2026, month: 9 }],
      ["MLB3", { ratePercent: 12.3456, year: 2026, month: 8 }],
    ]),
    bySku: new Map(),
    report: null,
    ...overrides,
  };
}

function taxLine(itemId: string, revenue: number, kind: DreTaxLine["kind"] = "active"): DreTaxLine {
  return { key: `item:${itemId}`, itemId, sku: null, title: "Produto", quantity: 1, revenue, kind };
}

describe("DRE-01 · estrutura e subtotais", () => {
  it("DRE-01 · ADS entra em Custos Variáveis: margem −1.783,22; lucro operacional −4.783,22", () => {
    const t = computeDreTotals(
      {
        ...ZERO_LINES,
        revenueMl: 63160.3,
        cancelledSalesMl: -2034.7,
        saleFeeMl: -7191.93,
        productCostErp: -30091.31,
        taxErp: -11395.19,
        sellerShippingMl: -8930.39,
        fullShippingMl: -500,
        fullStorageMl: -200,
        fullNonComplianceMl: -50,
      },
      4400,
      [{ costItemId: "rent", amount: 3000 }],
      [{ costItemId: "pack", amount: 150 }],
    );
    assert.equal(t.totalEntrada, 63160.3);
    assert.equal(t.margemContribuicao, -1783.22);
    assert.equal(t.totalCustoFixo, -3000);
    assert.equal(t.lucroOperacionalAntesInvestimentos, -4783.22);
    assert.equal(t.lucroOperacional, -4783.22);
  });

  it("DRE-01 · investimentos, saídas e entradas não operacionais: 10.000 − 1.000 − 500 − 200 + 700", () => {
    const t = computeDreTotals(
      { ...ZERO_LINES, revenueMl: 10000 },
      0,
      [{ costItemId: "rent", amount: 1000 }],
      [],
      [{ costItemId: "marketing", amount: 500 }],
      [{ costItemId: "multa", amount: 200 }],
      [{ costItemId: "venda-imobilizado", amount: 700 }],
    );
    assert.equal(t.margemContribuicao, 10000);
    assert.equal(t.lucroOperacionalAntesInvestimentos, 9000);
    assert.equal(t.lucroOperacional, 8500);
    assert.equal(t.resultadoLiquido, 9000);
    assert.equal(t.resultadoLiquidoPercent, 90);
  });

  it("DRE-01 · % sempre sobre o Total de Entrada; sem receita → sem %", () => {
    assert.equal(percentOfRevenue(-1783.22, 63160.3), -2.82);
    assert.equal(percentOfRevenue(100, 0), null);
  });
});

describe("DRE-02 · faturamento e canceladas", () => {
  it("DRE-02 · visão com cancelados: soma o bruto cancelado ao faturamento (e a linha o abate)", () => {
    const lines = applyDreIncludeCancelledView(
      { ...ZERO_LINES, revenueMl: 1000, cancelledSalesMl: -150 },
      { revenueGross: 100, productCostErp: 0, taxErp: 0 },
    );
    assert.equal(lines.revenueMl, 1100);
    assert.equal(lines.cancelledSalesMl, -150);
  });
});

describe("DRE-03 · classificação da fatura do ML e sinais", () => {
  it("DRE-03 · subtipos: PADS → ADS; CV → tarifa; CXC → cancelada; CDIFAL → DIFAL", () => {
    assert.equal(classifyMlBillingEntry("PADS", "Product Ads", "CHARGE"), "ads");
    assert.equal(classifyMlBillingEntry("CV", "Tarifa de venda", "CHARGE"), "saleFee");
    assert.equal(classifyMlBillingEntry("CXC", "Venda cancelada", "CHARGE"), "cancelled");
    assert.equal(classifyMlBillingEntry("CDIFAL", "DIFAL", "CHARGE"), "difal");
    assert.equal(classifyMlBillingEntry("CFONPN", "Taxa de parcelamento", "CHARGE"), "skip");
  });

  it("DRE-03 · cobrança subtrai, bônus soma", () => {
    assert.equal(applyBillingLineAmount("saleFee", -100, 12.5, false), -112.5);
    assert.equal(applyBillingLineAmount("saleFee", -100, 12.5, true), -87.5);
  });

  it("DRE-03 · DIV-05: devolução parcial sempre soma, mesmo como cobrança", () => {
    assert.equal(applyBillingLineAmount("partialReturn", 0, -25.41, false), 25.41);
    assert.equal(applyBillingLineAmount("partialReturn", 0, 25.41, false), 25.41);
  });
});

describe("DRE-04 · planilha Por Vendas (conciliação)", () => {
  it("DRE-04 · tarifa de venda vai para Tarifa ML com sinal negativo", () => {
    const r = aggregateReconciliationRows(
      [sheetRow({ feeDetails: [fee("Custo por vender no Mercado Livre", 19.26)] })],
      { difalCountsAsFee: false },
    );
    assert.equal(r.amounts.saleFeeMl, -19.26);
    assert.equal(r.amounts.specialFeesMl, 0);
  });

  it("DRE-04 · frete pago pelo comprador abate o frete do vendedor: 17,94 − 10,99 = 6,95", () => {
    const r = aggregateReconciliationRows(
      [
        sheetRow({
          shipmentId: "e1",
          buyerPaidShipping: 10.99,
          feeDetails: [fee("Tarifa de envio extra ou intermunicipal", 17.94)],
        }),
      ],
      { difalCountsAsFee: false },
    );
    assert.equal(r.amounts.sellerShippingMl, -6.95);
  });

  it("DRE-04 · DIFAL da planilha: Tarifas especiais no Simples; fora no Lucro Real (all)", () => {
    const rows = [sheetRow({ feeDetails: [fee("DIFAL", 7)] })];
    assert.equal(aggregateReconciliationRows(rows, { difalCountsAsFee: true }).amounts.specialFeesMl, -7);
    const lucroReal = aggregateReconciliationRows(rows, { difalCountsAsFee: false });
    assert.equal(lucroReal.amounts.specialFeesMl, 0);
    assert.equal(lucroReal.excludedFees[0]?.reason, "in_sales_tax");
  });
});

describe("DRE-07 · imposto sobre vendas", () => {
  it("DRE-07 · % exato do Tributário × receita: 10% de 1.000 + 12,3456% de 100 = 112,35", () => {
    const r = computeDreSalesTax([taxLine("MLB1", 1000), taxLine("MLB3", 100)], taxRates());
    assert.equal(r.computedTax, 112.35);
    assert.equal(r.taxErp, -112.35);
  });

  it("DRE-07 · % negativo abate o mês; total do mês com piso em zero", () => {
    const abate = computeDreSalesTax([taxLine("MLB1", 100), taxLine("MLB2", 100)], taxRates());
    assert.equal(abate.computedTax, 8);
    const credito = computeDreSalesTax([taxLine("MLB2", 500)], taxRates());
    assert.equal(credito.computedTax, -10);
    assert.equal(credito.taxErp, 0);
  });

  it("DRE-07 · cancelada e devolvida não entram no imposto do mês", () => {
    const r = computeDreSalesTax(
      [taxLine("MLB1", 1000), taxLine("MLB1", 500, "cancelled"), taxLine("MLB1", 300, "returned")],
      taxRates(),
    );
    assert.equal(r.computedTax, 100);
  });

  it("DRE-07 · Simples: alíquota do DAS sobre toda a receita", () => {
    const r = computeDreSalesTax(
      [taxLine("MLB9", 1000)],
      taxRates({ regime: "SIMPLES", simplesRatePercent: 6.5 }),
    );
    assert.equal(r.computedTax, 65);
  });
});

describe("DRE-08 · DIFAL cobrado pelo ML", () => {
  it("DRE-08 · vira tarifa no Simples ou quando a empresa não recolhe em todos os estados", () => {
    assert.equal(mlDifalCountsAsFee("SIMPLES"), true);
    assert.equal(mlDifalCountsAsFee("LUCRO_REAL", "all"), false);
    assert.equal(mlDifalCountsAsFee("LUCRO_REAL", "none"), true);
    assert.equal(mlDifalCountsAsFee("LUCRO_REAL", "some"), true);
  });
});
