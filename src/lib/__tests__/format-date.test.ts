import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatYmdBr, formatYmdBrOrDash } from "@/lib/format-date";

/** A cópia que existia em 5 telas antes de virar `formatYmdBr`. */
function legacyFormatYmdBr(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
}

describe("formatYmdBr", () => {
  it("reorganiza AAAA-MM-DD em DD/MM/AAAA", () => {
    assert.equal(formatYmdBr("2026-11-30"), "30/11/2026");
    assert.equal(formatYmdBr("2026-01-01"), "01/01/2026");
  });

  it("dá o mesmo resultado das cópias antigas para entradas válidas", () => {
    for (const ymd of ["2026-11-30", "2025-02-28", "2024-02-29", "2000-12-31", "2026-11-30-extra"]) {
      assert.equal(formatYmdBr(ymd), legacyFormatYmdBr(ymd), ymd);
    }
  });

  it("não troca o dia por causa do fuso (não passa por Date)", () => {
    assert.equal(formatYmdBr("2026-12-01"), "01/12/2026");
  });

  it("devolve o texto original quando ele não está no formato AAAA-MM-DD", () => {
    assert.equal(formatYmdBr("30/11/2026"), "30/11/2026");
    assert.equal(formatYmdBr(""), "");
  });
});

describe("formatYmdBrOrDash", () => {
  it("vazio ou null vira travessão", () => {
    assert.equal(formatYmdBrOrDash(null), "—");
    assert.equal(formatYmdBrOrDash(""), "—");
  });

  it("formata uma data válida", () => {
    assert.equal(formatYmdBrOrDash("2026-11-30"), "30/11/2026");
  });
});
