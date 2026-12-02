import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSkuSalesExcelFilename,
  buildSkuSalesExcelRows,
} from "@/lib/tax-report/sku/export-sku-sales-excel";
import type { DetalhamentoTributario } from "@/lib/tax-report/types";

function baseTransacao(
  overrides: Partial<DetalhamentoTributario["transacao"]> = {},
): DetalhamentoTributario["transacao"] {
  return {
    transactionKey: "k1",
    orderId: "ORD-1",
    orderDate: "2026-03-15T14:00:00.000Z",
    sku: "SKU-A",
    itemId: "MLB1",
    quantidade: 2,
    receitaBruta: 200,
    ufDestino: "SP",
    tipoDocumento: "CNPJ",
    documento: "12345678000199",
    contribuinteIcms: false,
    contribuinteSource: "ml_taxpayer_type",
    dadosFiscaisIndisponiveis: false,
    custoAquisicaoUnitario: 40,
    unitCostNf: 50,
    purchaseIcmsPercent: 18,
    hasIcmsSt: false,
    saleIcmsPercent: 18,
    extraCostsUnitario: 0,
    mercadoriaImportada: false,
    isMonophasic: false,
    saleFee: 0,
    freightCost: 0,
    ipiPercent: 0,
    ...overrides,
  };
}

function includedRow(
  overrides: Partial<DetalhamentoTributario> = {},
): DetalhamentoTributario {
  return {
    transacao: baseTransacao(),
    pisCofins: {
      baseDebito: 200,
      baseCredito: 41,
      pisDebito: 3.3,
      cofinsDebito: 15.2,
      debitoTotal: 18.5,
      pisCredito: 1.32,
      cofinsCredito: 6.08,
      creditoTotal: 7.4,
      liquido: 11.1,
      icmsExcluidoDaBase: 24,
      excludedIcmsFromBase: true,
      pisRatePercent: 1.65,
      cofinsRatePercent: 7.6,
    },
    icmsDifal: {
      ufOrigem: "SP",
      ufDestino: "SP",
      aliquotaInterestadual: 12,
      aliquotaInternaTotal: 18,
      icmsInterestadual: 24,
      difal: 6,
      icmsTotal: 30,
      isContribuinte: false,
      isOperacaoInterna: true,
    },
    icmsCreditoCompra: {
      baseUnitaria: 50,
      aliquotaPercent: 18,
      creditoTotal: 9,
    },
    creditoOutrasDespesas: null,
    cbsIbs: null,
    impostoTotal: 32.1,
    margemOperacionalEstimada: 78.9,
    incluidoNaApuracao: true,
    memoriaCalculo: ["Linha 1", "Linha 2"],
    ...overrides,
  };
}

describe("buildSkuSalesExcelRows", () => {
  it("maps included sale with numeric tax fields and percentages", () => {
    const [row] = buildSkuSalesExcelRows([includedRow()]);

    assert.equal(row.Data, "2026-03-15");
    assert.equal(row.Pedido, "ORD-1");
    assert.equal(row.UF, "SP");
    assert.equal(row["Doc."], "CNPJ");
    assert.equal(row.Qtd, 2);
    assert.equal(row.Receita, 200);
    assert.equal(row["PIS/COFINS"], 11.1);
    assert.equal(row["PIS débito"], 3.3);
    assert.equal(row["PIS crédito"], 1.32);
    assert.equal(row["COFINS débito"], 15.2);
    assert.equal(row["COFINS crédito"], 6.08);
    assert.equal(row.ICMS, 24);
    assert.equal(row["ICMS crédito compra"], 9);
    assert.equal(row.DIFAL, 6);
    assert.equal(row["Imp. oper. (R$)"], 32.1);
    assert.equal(row["Imp. oper. (%)"], 16.05);
    assert.equal(row["Margem oper. (R$)"], 78.9);
    assert.equal(row["Incluído na apuração"], "Sim");
    assert.equal(row["Memória de cálculo"], "Linha 1\nLinha 2");
  });

  it("maps excluded sale with null tax values", () => {
    const [row] = buildSkuSalesExcelRows([
      includedRow({
        incluidoNaApuracao: false,
        impostoTotal: 0,
        margemOperacionalEstimada: 0,
        memoriaCalculo: ["Excluída"],
      }),
    ]);

    assert.equal(row["PIS/COFINS"], null);
    assert.equal(row.ICMS, null);
    assert.equal(row.DIFAL, null);
    assert.equal(row["Imp. oper. (R$)"], null);
    assert.equal(row["Imp. oper. (%)"], null);
    assert.equal(row["Margem oper. (R$)"], null);
    assert.equal(row["Incluído na apuração"], "Não");
    assert.equal(row["Memória de cálculo"], "Excluída");
  });
});

describe("buildSkuSalesExcelFilename", () => {
  it("sanitizes sku and pads month", () => {
    assert.equal(
      buildSkuSalesExcelFilename({ sku: "SKU/A+B", year: 2026, month: 3 }),
      "relatorio-tributario-SKU_A_B-2026-03.xlsx",
    );
  });

  it("uses periodLabel instead of year/month when present", () => {
    assert.equal(
      buildSkuSalesExcelFilename({
        sku: "SKU-A",
        year: null,
        month: null,
        periodLabel: "2026-07-25_a_2026-08-05",
      }),
      "relatorio-tributario-SKU-A-2026-07-25_a_2026-08-05.xlsx",
    );
  });
});
