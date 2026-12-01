import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  monthlyTaxPostBodySchema,
  reportGenerationBodySchema,
} from "@/lib/tax-report/monthly-tax-request";

describe("monthlyTaxPostBodySchema", () => {
  it("aceita os corpos que as telas enviam hoje", () => {
    for (const body of [
      { year: 2026, month: 11, mode: "recompute" },
      { year: 2026, month: 11, mode: "preview" },
      { year: 2026, month: 11, force: true, stream: true },
    ]) {
      assert.equal(monthlyTaxPostBodySchema.safeParse(body).success, true, JSON.stringify(body));
    }
  });

  it("aceita ano e mês como texto, como o Number(...) antigo", () => {
    const parsed = monthlyTaxPostBodySchema.parse({ year: "2026", month: "11" });
    assert.equal(parsed.year, 2026);
    assert.equal(parsed.month, 11);
  });

  it("recusa ano e mês inválidos", () => {
    for (const body of [{ year: 1999, month: 1 }, { year: 2026, month: 13 }, {}]) {
      assert.equal(monthlyTaxPostBodySchema.safeParse(body).success, false, JSON.stringify(body));
    }
  });

  it("recusa um modo desconhecido", () => {
    assert.equal(
      monthlyTaxPostBodySchema.safeParse({ year: 2026, month: 11, mode: "apagar" }).success,
      false,
    );
  });

  it("valida a correção manual de UF por pedido", () => {
    const valid = {
      year: 2026,
      month: 11,
      overrides: { "2000012345": { ufDestino: "SP", contribuinteIcms: false, tipoDocumento: "CPF" } },
    };
    assert.equal(monthlyTaxPostBodySchema.safeParse(valid).success, true);

    for (const override of [
      { ufDestino: "XX", contribuinteIcms: false },
      { ufDestino: "SP", contribuinteIcms: "não" },
      { ufDestino: "SP", contribuinteIcms: false, tipoDocumento: "RG" },
      { ufDestino: "SP", contribuinteIcms: false, extra: 1 },
    ]) {
      const body = { year: 2026, month: 11, overrides: { "2000012345": override } };
      assert.equal(monthlyTaxPostBodySchema.safeParse(body).success, false, JSON.stringify(override));
    }
  });
});

describe("reportGenerationBodySchema (simulação do Simples)", () => {
  it("aceita ano, mês, force e stream", () => {
    const parsed = reportGenerationBodySchema.parse({ year: 2026, month: 3, force: false, stream: true });
    assert.deepEqual(parsed, { year: 2026, month: 3, force: false, stream: true });
  });
});
