import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatFinancialPercent } from "@/lib/pricing/financial-margin";
import { formatIcmsRate } from "@/components/configuracoes/icms-rates-table/format";

/** O `pct` que o painel do Tributário usava antes: ponto como separador. */
function legacyPercent(value: number): string {
  return `${value.toFixed(2)}%`;
}

/** O `pct` que a tabela de alíquotas de ICMS usava antes: fração → %. */
function legacyIcmsRate(fraction: number): string {
  return `${(fraction * 100).toFixed(2)}%`;
}

const commaOnly = (s: string) => s.replace(".", ",");

describe("formatFinancialPercent no lugar do pct com toFixed(2)", () => {
  it("com até 2 casas muda só o separador: mesmos dígitos", () => {
    for (let i = -3000; i <= 3000; i++) {
      const v = i / 100; // -30,00% a 30,00%, inclui imposto negativo (ST)
      assert.equal(formatFinancialPercent(v), commaOnly(legacyPercent(v)), String(v));
    }
    for (const v of [99.99, 18.000000000000004, 3.5000000000000004, -0.125, 0.125, 0.375]) {
      assert.equal(formatFinancialPercent(v), commaOnly(legacyPercent(v)), String(v));
    }
  });

  // Mudança aprovada pelo usuário em 2026-11-30: no empate da 3ª casa, o
  // `toFixed` arredonda o float binário (1,005 é guardado como 1,00499…) e o
  // `formatFinancialPercent` arredonda o decimal, como o resto da Maipo já faz.
  // Só exibição: o imposto calculado não muda.
  it("com 3 ou 4 casas terminando em 5, arredonda o decimal (mudança aprovada)", () => {
    assert.equal(legacyPercent(1.005), "1.00%");
    assert.equal(formatFinancialPercent(1.005), "1,01%");
    assert.equal(legacyPercent(2.675), "2.67%");
    assert.equal(formatFinancialPercent(2.675), "2,68%");
  });
});

describe("formatIcmsRate (tabela de alíquotas)", () => {
  it("exibe a fração em % com vírgula e o mesmo número de antes", () => {
    const rates = [0.01, 0.015, 0.02, 0.04, 0.07, 0.12, 0.17, 0.175, 0.18, 0.19, 0.195, 0.2, 0.205, 0.21, 0.22, 0.225, 0.23];
    for (const r of rates) {
      assert.equal(formatIcmsRate(r), commaOnly(legacyIcmsRate(r)), String(r));
    }
    // alíquota + FCP, como a coluna de total soma
    for (const [base, fcp] of [[0.18, 0.02], [0.17, 0.01], [0.205, 0.02], [0.19, 0.015]]) {
      assert.equal(formatIcmsRate(base + fcp), commaOnly(legacyIcmsRate(base + fcp)));
    }
  });

  it("exemplo: 18% vira 18,00%", () => {
    assert.equal(formatIcmsRate(0.18), "18,00%");
  });
});
