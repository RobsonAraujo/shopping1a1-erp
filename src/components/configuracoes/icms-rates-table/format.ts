import { formatFinancialPercent } from "@/lib/pricing/financial-margin";

/** Alíquota guardada como fração (`0.18`) exibida em %, com 2 casas: "18,00%". */
export function formatIcmsRate(fraction: number): string {
  return formatFinancialPercent(fraction * 100);
}
