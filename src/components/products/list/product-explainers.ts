import {
  formatFinancialMoney,
  formatFinancialPercent,
} from "@/lib/pricing/financial-margin";
import type { ProductView } from "@/lib/products/product-data";
import { TAX_REPORT_MONTH_NAMES } from "@/lib/tax-report/routes";

/** Textos que explicam os números de Meus Produtos (ícones de ajuda e a nota
 *  do imposto). */

const DATE_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Janela termina há mais que isso → a nota sugere recalcular o Tributário. */
const TAX_WINDOW_STALE_DAYS = 3;

export function formatPricingCostExplainer(product: ProductView): string {
  const base = product.hasIcmsSt
    ? (product.purchaseCostWithSt ?? 0)
    : product.unitCostNf;
  const baseLabel = product.hasIcmsSt
    ? "Custo unitário NF + ICMS-ST"
    : "Custo unitário NF";
  const ipiText =
    product.ipiPercent > 0
      ? ` + IPI ${formatFinancialPercent(product.ipiPercent)}`
      : " (IPI 0%)";
  const resultText =
    product.pricingCost !== null
      ? ` = ${formatFinancialMoney(product.pricingCost)}`
      : "";
  return `${baseLabel} (${formatFinancialMoney(base)})${ipiText}${resultText}.`;
}

function daysSince(iso: string): number {
  const diffMs = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

function taxReportPeriodLabel(year: number, month: number): string {
  return `${TAX_REPORT_MONTH_NAMES[month - 1] ?? month}/${year}`;
}

/** `YYYY-MM-DD` → `DD/MM`. */
export function formatYmdDayMonth(ymd: string): string {
  const [, month, day] = ymd.split("-");
  return `${day}/${month}`;
}

/** Dias corridos entre `ymd` e hoje (calendário local). */
function daysSinceYmd(ymd: string): number {
  const [year, month, day] = ymd.split("-").map(Number);
  const now = new Date();
  const diffMs =
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
    Date.UTC(year, month - 1, day);
  return Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24)));
}

export function isTaxWindowStale(windowTo: string): boolean {
  return daysSinceYmd(windowTo) > TAX_WINDOW_STALE_DAYS;
}

export const SIMPLES_TAX_EXPLAINER =
  "Alíquota efetiva do Simples Nacional (DAS), informada manualmente em Configurações > Empresa — aplicada da mesma forma a todos os produtos (o Simples não apura ICMS/PIS/COFINS por SKU).";

export function productTaxExplainer(product: ProductView): string {
  if (product.taxPercent === null || !product.taxPercentGeneratedAt) {
    return "Este anúncio ainda não aparece em nenhum relatório tributário calculado. Gere/recalcule o relatório tributário do mês em que ele vendeu para obter o imposto médio dele.";
  }
  if (
    product.taxPercentBasis === "rolling30d" &&
    product.taxPercentPeriodFrom &&
    product.taxPercentPeriodTo
  ) {
    return `% operacional de imposto das vendas deste anúncio de ${formatYmdDayMonth(product.taxPercentPeriodFrom)} a ${formatYmdDayMonth(product.taxPercentPeriodTo)} (últimos 30 dias apurados no relatório tributário): imposto ÷ receita. Se houve vendas ou mudanças fiscais recentes, recalcule o relatório tributário para atualizar este valor.`;
  }
  const monthLabel =
    product.taxPercentYear !== null && product.taxPercentMonth !== null
      ? taxReportPeriodLabel(product.taxPercentYear, product.taxPercentMonth)
      : "mês mais recente";
  return `Este anúncio não vendeu nos últimos 30 dias apurados no relatório tributário — usamos o % operacional de ${monthLabel}, o mês mais recente em que ele vendeu (recalculado em ${DATE_FORMATTER.format(new Date(product.taxPercentGeneratedAt))}, ${daysSince(product.taxPercentGeneratedAt)} dia(s) atrás).`;
}

/** O texto completo da coluna Imposto, aberto pelo ícone de ajuda da nota. */
export function taxColumnExplainer(
  taxWindow: { from: string; to: string } | null,
  taxReportGeneratedAt: string,
): string {
  if (taxWindow) {
    const from = formatYmdDayMonth(taxWindow.from);
    const to = formatYmdDayMonth(taxWindow.to);
    const tail = isTaxWindowStale(taxWindow.to)
      ? `As vendas depois de ${to} ainda não entraram: recalcule o relatório tributário para incluí-las.`
      : "Se houve mudanças fiscais recentes, recalcule o relatório tributário.";
    return `Coluna Imposto: média das vendas de ${from} a ${to} apuradas no relatório tributário. Anúncio sem venda nesse período usa o mês mais recente em que vendeu. ${tail}`;
  }
  return `Coluna Imposto: % do mês mais recente em que cada anúncio vendeu no relatório tributário (gerado em ${DATE_FORMATTER.format(new Date(taxReportGeneratedAt))}, ${daysSince(taxReportGeneratedAt)} dia(s) atrás). Se houve vendas ou mudanças fiscais recentes, recalcule o relatório tributário.`;
}
