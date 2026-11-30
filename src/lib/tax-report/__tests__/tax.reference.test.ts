/**
 * Teste de referência do núcleo financeiro: o valor esperado só muda com
 * aprovação registrada em docs/CORE_BUSINESS_RULES.md (histórico da regra).
 * `DIV-xx` = comportamento atual travado enquanto a divergência espera decisão.
 *
 * Venda-padrão: R$ 100 para CPF, origem SP, compra de R$ 50 com 12% de ICMS,
 * Lucro Real, PIS 1,65% + COFINS 7,6%, ICMS fora da base do PIS/COFINS.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calcularCreditoAds,
  calcularCreditoFrete,
  calcularCreditoMeliFee,
} from "@/lib/tax-report/calculators/credito-outras-despesas";
import { obterAliquotaInterestadual } from "@/lib/tax-report/calculators/icms-difal";
import {
  DEFAULT_COFINS_RATE,
  DEFAULT_ORIGIN_UF,
  DEFAULT_PIS_RATE,
  difalCollectionKey,
  isDifalRecolhido,
} from "@/lib/tax-report/config";
import { DEFAULT_PIS_COFINS_PERCENT } from "@/lib/pricing/product-pricing";
import { calcularDetalhamentoTransacao } from "@/lib/tax-report/service/compute-report";
import type { IcmsRateRow, TaxCompanyConfig, TransacaoVenda } from "@/lib/tax-report/types";

const CONFIG: TaxCompanyConfig = {
  taxRegime: "LUCRO_REAL",
  originUf: "SP",
  pisRatePercent: 1.65,
  cofinsRatePercent: 7.6,
  excludeIcmsFromPisCofinsBase: true,
  considerIcmsStRecuperavel: true,
  simplesAliquotaEfetivaPercent: null,
};

const ICMS_RATES = new Map<string, IcmsRateRow>([
  ["SP", { uf: "SP", aliquotaBase: 0.18, fcp: 0 }],
  ["RJ", { uf: "RJ", aliquotaBase: 0.2, fcp: 0.02 }],
  ["BA", { uf: "BA", aliquotaBase: 0.205, fcp: 0 }],
]);

function venda(overrides: Partial<TransacaoVenda> = {}): TransacaoVenda {
  return {
    transactionKey: "1-MLB1-SKU1",
    orderId: "1",
    orderDate: "2026-10-10T12:00:00.000-03:00",
    sku: "SKU1",
    itemId: "MLB1",
    quantidade: 1,
    receitaBruta: 100,
    ufDestino: "RJ",
    tipoDocumento: "CPF",
    documento: null,
    contribuinteIcms: false,
    contribuinteSource: null,
    dadosFiscaisIndisponiveis: false,
    custoAquisicaoUnitario: 50,
    unitCostNf: 50,
    purchaseIcmsPercent: 12,
    hasIcmsSt: false,
    saleIcmsPercent: 0,
    extraCostsUnitario: 0,
    mercadoriaImportada: false,
    isMonophasic: false,
    saleFee: 0,
    freightCost: 0,
    ipiPercent: 0,
    ...overrides,
  };
}

function detalhe(transacao: TransacaoVenda, config: TaxCompanyConfig = CONFIG) {
  return calcularDetalhamentoTransacao({
    transacao,
    config,
    icmsRates: ICMS_RATES,
    cbsIbsVigencia: null,
    year: 2026,
    incluirNaApuracao: true,
  });
}

describe("TRI-01 · regime e padrões da empresa", () => {
  it("TRI-01 · sem configuração salva: PIS 1,65%, COFINS 7,6% (9,25%), origem SP", () => {
    assert.equal(DEFAULT_PIS_RATE, 1.65);
    assert.equal(DEFAULT_COFINS_RATE, 7.6);
    assert.equal(DEFAULT_PIS_COFINS_PERCENT, 9.25);
    assert.equal(DEFAULT_ORIGIN_UF, "SP");
  });
});

describe("TRI-02 · alíquota interestadual", () => {
  const rate = (ufOrigem: string, ufDestino: string, mercadoriaImportada = false) =>
    obterAliquotaInterestadual({ ufOrigem, ufDestino, mercadoriaImportada });

  it("TRI-02 · 12% padrão; 7% do Sul/Sudeste (sem ES) para N/NE/CO/ES; 4% importado; 0 interna", () => {
    assert.equal(rate("SP", "RJ"), 0.12);
    assert.equal(rate("SP", "BA"), 0.07);
    assert.equal(rate("RJ", "ES"), 0.07);
    assert.equal(rate("BA", "SP"), 0.12);
    assert.equal(rate("SP", "RJ", true), 0.04);
    assert.equal(rate("SP", "SP"), 0);
  });
});

describe("TRI-03 · venda interna (ICMS da tabela da UF)", () => {
  it("TRI-03 · SP→SP: ICMS 18 − crédito 6; PIS/COFINS sobre 82; imposto 14,95", () => {
    const d = detalhe(venda({ ufDestino: "SP" }));
    assert.equal(d.icmsDifal?.icmsTotal, 18);
    assert.equal(d.pisCofins?.baseDebito, 82);
    assert.equal(d.pisCofins?.liquido, 2.95);
    assert.equal(d.impostoTotal, 14.95);
  });
});

describe("TRI-04 · incentivo de ICMS por NCM", () => {
  it("TRI-04 · alíquota final 12% na venda interna; crédito de compra integral; imposto 9,51", () => {
    const d = detalhe(
      venda({
        ufDestino: "SP",
        incentivoIcms: { ncm: "85163100", aliquotaPercent: 12, appliesTo: "all" },
      }),
    );
    assert.equal(d.icmsDifal?.icmsTotal, 12);
    assert.equal(d.icmsCreditoCompra?.creditoTotal, 6);
    assert.equal(d.pisCofins?.baseDebito, 88);
    assert.equal(d.impostoTotal, 9.51);
  });
});

describe("TRI-05 · DIFAL e DIFAL não recolhido", () => {
  it("TRI-05 · SP→RJ para CPF: 12 + DIFAL 10 (RJ 20% + FCP 2%); imposto 18,59", () => {
    const d = detalhe(venda());
    assert.equal(d.icmsDifal?.icmsInterestadual, 12);
    assert.equal(d.icmsDifal?.difal, 10);
    assert.equal(d.pisCofins?.baseDebito, 78);
    assert.equal(d.impostoTotal, 18.59);
  });

  it("TRI-05 · DIFAL não recolhido sai do imposto, mas continua fora da base do PIS/COFINS: 8,59", () => {
    const d = detalhe(venda(), { ...CONFIG, difalCollection: "none" });
    assert.equal(d.icmsDifal?.difalNaoRecolhido, true);
    assert.equal(d.pisCofins?.baseDebito, 78);
    assert.equal(d.impostoTotal, 8.59);
  });

  it("TRI-05 · SP→BA: 7% + DIFAL 13,5; imposto 17,22", () => {
    const d = detalhe(venda({ ufDestino: "BA" }));
    assert.equal(d.icmsDifal?.icmsInterestadual, 7);
    assert.equal(d.icmsDifal?.difal, 13.5);
    assert.equal(d.impostoTotal, 17.22);
  });

  it("TRI-05 · contribuinte (CNPJ): sem DIFAL; imposto 9,51", () => {
    const d = detalhe(venda({ tipoDocumento: "CNPJ", contribuinteIcms: true }));
    assert.equal(d.icmsDifal?.difal, 0);
    assert.equal(d.icmsDifal?.icmsTotal, 12);
    assert.equal(d.impostoTotal, 9.51);
  });

  it("TRI-05 · onde recolhe: all / none / some", () => {
    assert.equal(isDifalRecolhido(CONFIG, "RJ"), true);
    assert.equal(isDifalRecolhido({ ...CONFIG, difalCollection: "none" }, "RJ"), false);
    const some = { ...CONFIG, difalCollection: "some" as const, difalCollectedUfs: ["RJ"] };
    assert.equal(isDifalRecolhido(some, "RJ"), true);
    assert.equal(isDifalRecolhido(some, "BA"), false);
    assert.equal(difalCollectionKey({ ...some, difalCollectedUfs: ["RJ", "BA"] }), "some:BA,RJ");
  });
});

describe("TRI-06 · crédito de ICMS na compra e ressarcimento de ST", () => {
  it("TRI-06 · ST vendido para outro estado: crédito próprio 6 + ST 10 = 16; imposto 8,59", () => {
    const d = detalhe(venda({ hasIcmsSt: true, purchaseCostWithSt: 60 }));
    assert.equal(d.icmsCreditoCompra?.stRecuperavelTotal, 10);
    assert.equal(d.icmsCreditoCompra?.creditoTotal, 16);
    assert.equal(d.impostoTotal, 8.59);
  });

  it("TRI-06 · ST vendido dentro do estado: sem ICMS de saída e sem crédito; imposto 4,62", () => {
    const d = detalhe(venda({ hasIcmsSt: true, purchaseCostWithSt: 60, ufDestino: "SP" }));
    assert.equal(d.icmsDifal?.icmsTotal, 0);
    assert.equal(d.icmsCreditoCompra?.creditoTotal, 0);
    assert.equal(d.impostoTotal, 4.62);
  });
});

describe("TRI-07 · PIS/COFINS não cumulativo", () => {
  it("TRI-07 · débito sobre (receita − ICMS destacado); crédito sobre o custo NF", () => {
    const d = detalhe(venda({ ufDestino: "SP" }));
    assert.equal(d.pisCofins?.debitoTotal, 7.58);
    assert.equal(d.pisCofins?.creditoTotal, 4.63);
  });

  it("TRI-07 · DIV-07: monofásico zera PIS/COFINS, mas mantém o crédito de 9,25% da tarifa", () => {
    const d = detalhe(venda({ ufDestino: "SP", isMonophasic: true, saleFee: 10 }));
    assert.equal(d.pisCofins?.liquido, 0);
    assert.equal(d.creditoOutrasDespesas?.creditoTotal, 0.93);
    assert.equal(d.impostoTotal, 11.07);
  });
});

describe("TRI-08 · créditos de 9,25% sobre outras despesas", () => {
  it("TRI-08 · tarifa ML 10 → 0,93; frete 20 → 1,85; ADS rateado pela receita", () => {
    assert.equal(calcularCreditoMeliFee(10).credito, 0.93);
    assert.equal(calcularCreditoFrete(20).credito, 1.85);
    const ads = calcularCreditoAds({
      receitaBrutaVenda: 100,
      receitaTotalItemMes: 1000,
      gastoAdsTotalItemMes: 200,
    });
    assert.equal(ads.base, 20);
    assert.equal(ads.credito, 1.85);
  });

  it("TRI-08 · na venda: tarifa 10 tira 0,93 do imposto (14,95 → 14,02)", () => {
    assert.equal(detalhe(venda({ ufDestino: "SP", saleFee: 10 })).impostoTotal, 14.02);
  });

  it("TRI-08 · DIV-01: 2 unidades com tarifa de 10 por unidade creditam só 0,93", () => {
    const d = detalhe(venda({ ufDestino: "SP", saleFee: 10, quantidade: 2, receitaBruta: 200 }));
    assert.equal(d.creditoOutrasDespesas?.creditoTotal, 0.93);
    assert.equal(d.impostoTotal, 28.99);
  });
});

describe("TRI-09 · imposto operacional por venda", () => {
  it("TRI-09 · = PIS/COFINS líquido + ICMS devido − crédito de compra − créditos 9,25%", () => {
    const d = detalhe(venda({ ufDestino: "SP", freightCost: 20 }));
    // 2,95 + 18 − 6 − 1,85
    assert.equal(d.impostoTotal, 13.1);
  });

  it("TRI-09 · DIV-03: sem UF do comprador não há ICMS de saída, mas o crédito entra: −1,38", () => {
    const d = detalhe(venda({ ufDestino: null }));
    assert.equal(d.icmsDifal, null);
    assert.equal(d.icmsCreditoCompra?.creditoTotal, 6);
    assert.equal(d.impostoTotal, -1.38);
  });
});
