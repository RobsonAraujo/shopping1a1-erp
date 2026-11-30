/**
 * Teste de referência do núcleo financeiro: o valor esperado só muda com
 * aprovação registrada em docs/CORE_BUSINESS_RULES.md (histórico da regra).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ANEXO_I_FAIXAS } from "@/lib/simples-nacional/anexo-i-table";
import {
  calcularAliquotaEfetivaNominal,
  calcularComposicaoDas,
  encontrarFaixaPorRbt12,
} from "@/lib/simples-nacional/das-calculator";

describe("TRI-13 · Simples Nacional (Anexo I)", () => {
  it("TRI-13 · alíquota efetiva nominal = (RBT12 × nominal − parcela) ÷ RBT12", () => {
    assert.equal(encontrarFaixaPorRbt12(150_000).faixa, 1);
    assert.equal(calcularAliquotaEfetivaNominal(150_000, encontrarFaixaPorRbt12(150_000)), 4);
    const faixa3 = encontrarFaixaPorRbt12(500_000);
    assert.equal(faixa3.faixa, 3);
    // (500.000 × 9,5% − 13.860) ÷ 500.000 = 6,728%
    assert.equal(calcularAliquotaEfetivaNominal(500_000, faixa3), 6.73);
  });

  it("TRI-13 · acima do teto cai na faixa 6", () => {
    assert.equal(encontrarFaixaPorRbt12(5_000_000).faixa, 6);
  });

  it("TRI-13 · repartição do DAS pela faixa: R$ 1.000 na faixa 1 → ICMS 340", () => {
    assert.equal(calcularComposicaoDas(1000, encontrarFaixaPorRbt12(150_000)).icms, 340);
  });

  it("TRI-13 · DIV-02: faixas 5 e 6 com a mesma repartição, somando 99,9%", () => {
    const [faixa5, faixa6] = [ANEXO_I_FAIXAS[4], ANEXO_I_FAIXAS[5]];
    assert.deepEqual(faixa6.composicaoPercentual, faixa5.composicaoPercentual);
    const soma = Object.values(faixa5.composicaoPercentual).reduce((a, b) => a + b, 0);
    assert.equal(Math.round(soma * 100) / 100, 99.9);
  });
});
