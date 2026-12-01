"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FileSearch, Info, RefreshCw, Scale, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { UserFeedback } from "@/components/ui/user-feedback";
import { FormSelect } from "@/components/ui/form-select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  TaxFixedCostsModal,
  type TaxFixedCostItemRow,
} from "@/components/relatorio-tributario/TaxFixedCostsModal";
import {
  TaxActionOverlay,
  TaxReportGenerationOverlay,
  type TaxReportProgressState,
} from "@/components/relatorio-tributario/TaxReportGenerationOverlay";
import { MonthlyTaxReportBodySkeleton } from "@/components/relatorio-tributario/MonthlyTaxReportSkeleton";
import { TaxReportSkuTable } from "@/components/relatorio-tributario/tax-report-sku-table";
import {
  TAX_REPORT_INTERRUPTED_MESSAGE,
  TaxMonthKpi,
  TaxReportDreLine,
  TaxReportStatusBanner,
  dreFollowUpMessage,
  taxReportSavedMessage,
} from "@/components/relatorio-tributario/TaxReportStatusPanel";
import { TaxRecalcConfirmDialog } from "@/components/relatorio-tributario/TaxRecalcConfirmDialog";
import { useTaxRecalcConfirm } from "@/components/relatorio-tributario/use-tax-recalc-confirm";
import { ItemListSearch } from "@/components/shared/ItemListSearch";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { isAbortError, logClientError, readApiError } from "@/lib/api/api-client-error";
import { reportsConfig } from "@/config/reports";
import { useSSEStream } from "@/hooks/use-sse-stream";
import { useBeforeUnloadGuard } from "@/hooks/use-before-unload-guard";
import { lastDaysYmdRange, todayYmdLocal } from "@/lib/date-range";
import { formatFinancialMoney } from "@/lib/pricing/financial-margin";
import { filterByItemListSearch } from "@/lib/item-list-search";
import { formatYmdBr } from "@/lib/format-date";
import { getZonedYearMonth } from "@/lib/mercadolibre/revenue-periods";
import {
  TAX_REPORT_MONTH_NAMES,
  taxReportSkuPath,
  taxReportSkuPeriodPath,
} from "@/lib/tax-report/routes";
import type {
  TaxReportDreFollowUp,
  TaxReportPayload,
  TaxReportSavedSummary,
  TaxReportScreenStatus,
} from "@/lib/tax-report/types";
import { cn } from "@/lib/utils";

/** O título diz qual ação falhou: nem todo erro desta tela é de carregamento. */
const ERROR_TITLE = {
  load: "Não foi possível carregar o relatório",
  recalc: "Não foi possível recalcular o relatório",
  dre: "Não foi possível atualizar o DRE",
} as const;

/**
 * Data e hora no fuso do relatório. Sem fuso fixo, o servidor (UTC em
 * produção) e o navegador escreviam horários diferentes no mesmo HTML.
 */
function formatDateTimeBr(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: reportsConfig.catalogCompetitionTimezone,
  });
}

function MetaChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--background)] px-2.5 py-0.5 text-xs text-[var(--muted-foreground)] tabular-nums">
      {children}
    </span>
  );
}

export function MonthlyTaxReportClient({
  initialYear,
  initialMonth,
  initialCompanyTaxRegime,
  initialFixedCostItems,
  initialReport,
  initialReportStatus,
}: {
  initialYear: number;
  initialMonth: number;
  initialCompanyTaxRegime: string | null;
  initialFixedCostItems: TaxFixedCostItemRow[];
  initialReport: TaxReportPayload | null;
  initialReportStatus: TaxReportScreenStatus | null;
}) {
  const now = getZonedYearMonth();
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [mode, setMode] = useState<"month" | "period">("month");
  const [fromDate, setFromDate] = useState(todayYmdLocal);
  const [toDate, setToDate] = useState(todayYmdLocal);
  const [rangePreset, setRangePreset] = useState<"custom" | 7 | 15 | 30>(7);
  const [missingMonths, setMissingMonths] = useState<
    { year: number; month: number }[]
  >([]);
  const [report, setReport] = useState<TaxReportPayload | null>(initialReport);
  const [reportStatus, setReportStatus] =
    useState<TaxReportScreenStatus | null>(initialReportStatus);
  /** Ação curta em andamento (recálculo com vendas salvas, imposto do DRE): bloqueia a tela. */
  const [actionOverlay, setActionOverlay] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const actionBusy = actionOverlay !== null;
  /** Custos fixos editados nesta tela depois do cálculo do mês. */
  const [fixedCostsChanged, setFixedCostsChanged] = useState(false);
  const [loading, setLoading] = useState(false);
  const [generateProgress, setGenerateProgress] =
    useState<TaxReportProgressState | null>(null);
  const [error, setError] = useState<{ title: string; message: string } | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [fixedCostModalOpen, setFixedCostModalOpen] = useState(false);
  const [fixedCostItems, setFixedCostItems] =
    useState<TaxFixedCostItemRow[]>(initialFixedCostItems);
  const [companyTaxRegime] = useState<string | null>(initialCompanyTaxRegime);
  const isPeriodMode = mode === "period";
  const skipNextFixedCostFetch = useRef(true);
  const skipNextReportFetch = useRef(true);
  // Só a última troca de período vale: meses grandes demoram mais para chegar, e
  // uma resposta atrasada de outro mês não pode sobrescrever a tela.
  const reportRequest = useRef<AbortController | null>(null);
  const fixedCostRequest = useRef<AbortController | null>(null);
  /** Se o recálculo em andamento já recebeu o evento final do servidor. */
  const generationCompleted = useRef(false);
  /** Faturamento na tela ao recalcular, para confirmar o que mudou no fim. */
  const revenueBeforeGeneration = useRef<number | null>(null);

  const applyPreset = useCallback((days: 7 | 15 | 30) => {
    const { from, to } = lastDaysYmdRange(days);
    setRangePreset(days);
    setFromDate(from);
    setToDate(to);
  }, []);

  const switchToPeriod = useCallback(() => {
    if (mode === "period") return;
    setMode("period");
    applyPreset(rangePreset === "custom" ? 7 : rangePreset);
  }, [mode, rangePreset, applyPreset]);

  const switchToMonth = useCallback(() => {
    setMode("month");
  }, []);

  const loadFixedCostItems = useCallback(async () => {
    fixedCostRequest.current?.abort();
    const controller = new AbortController();
    fixedCostRequest.current = controller;
    try {
      const res = await fetch(
        `/api/tax-report/fixed-cost-items?year=${year}&month=${month}`,
        { signal: controller.signal },
      );
      if (!res.ok) return;
      const data = (await res.json()) as { items: TaxFixedCostItemRow[] };
      setFixedCostItems(data.items);
    } catch (error) {
      // Não bloqueia a tela principal do relatório; trocar de mês cancela a busca.
      if (!isAbortError(error)) logClientError("tax-report fixed costs load", error);
    }
  }, [year, month]);

  useEffect(() => {
    setFixedCostsChanged(false);
  }, [year, month]);

  useEffect(() => {
    // O ano/mês inicial já chega via prop (carregado no servidor) — só refaz
    // a busca quando o usuário troca o período.
    if (skipNextFixedCostFetch.current) {
      skipNextFixedCostFetch.current = false;
      return;
    }
    void loadFixedCostItems();
  }, [loadFixedCostItems]);

  const loadReport = useCallback(async () => {
    reportRequest.current?.abort();
    const controller = new AbortController();
    reportRequest.current = controller;
    setLoading(true);
    setError(null);
    setMissingMonths([]);
    try {
      const res = await fetch(
        isPeriodMode
          ? `/api/reports/period-tax?from=${fromDate}&to=${toDate}&summary=1`
          : `/api/reports/monthly-tax?year=${year}&month=${month}`,
        { signal: controller.signal },
      );
      if (res.status === 404) {
        setReport(null);
        setReportStatus(null);
        return;
      }
      if (!res.ok) {
        throw new Error(await readApiError(res, "monthly_tax_load_failed"));
      }
      const data = (await res.json()) as TaxReportPayload & {
        missingMonths?: { year: number; month: number }[];
        reportStatus?: TaxReportScreenStatus;
      };
      setMissingMonths(data.missingMonths ?? []);
      setReport(data);
      setReportStatus(data.reportStatus ?? null);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError({
        title: ERROR_TITLE.load,
        message: e instanceof Error ? e.message : "Erro ao carregar relatório",
      });
      setReport(null);
      setReportStatus(null);
    } finally {
      if (reportRequest.current === controller) setLoading(false);
    }
  }, [isPeriodMode, year, month, fromDate, toDate]);

  const monthName = TAX_REPORT_MONTH_NAMES[month - 1] ?? "";
  const monthLabel = monthName.toLowerCase();

  const notifyDreFollowUp = useCallback(
    (followUp: TaxReportDreFollowUp | undefined) => {
      const message = dreFollowUpMessage(followUp, monthLabel);
      if (!message) return;
      if (message.tone === "success") toast.success(message.text);
      else if (message.tone === "warning") toast.warning(message.text);
      else toast(message.text);
    },
    [monthLabel],
  );

  const generateSSE = useSSEStream<
    | ({ type: "progress" } & TaxReportProgressState)
    | {
        type: "complete";
        dreFollowUp?: TaxReportDreFollowUp;
        saved?: TaxReportSavedSummary;
      }
    | { type: "error"; message: string }
  >(
    useCallback(
      async (event) => {
        if (event.type === "progress") {
          setGenerateProgress({
            phase: event.phase,
            message: event.message,
            current: event.current,
            total: event.total,
          });
        } else if (event.type === "complete") {
          generationCompleted.current = true;
          setFixedCostsChanged(false);
          // Já gravou: daqui em diante a espera é só para buscar os números.
          setGenerateProgress({
            phase: "done",
            message: "Relatório salvo. Carregando os novos números…",
          });
          await loadReport();
          const savedMessage = taxReportSavedMessage(
            revenueBeforeGeneration.current,
            event.saved,
            monthName,
          );
          if (savedMessage) toast.success(savedMessage);
          notifyDreFollowUp(event.dreFollowUp);
        } else if (event.type === "error") {
          throw new Error(event.message);
        }
      },
      [loadReport, monthName, notifyDreFollowUp],
    ),
  );

  /** Recalcula sobre as vendas já salvas — sem chamar o Mercado Livre. */
  const recomputeSaved = useCallback(async () => {
    setActionOverlay({
      title: `Atualizando o cálculo de ${TAX_REPORT_MONTH_NAMES[month - 1]?.toLowerCase() ?? month}/${year}`,
      message:
        "Recalculando com as vendas já salvas e atualizando o imposto do DRE do mês — sem buscar nada no Mercado Livre.",
    });
    setError(null);
    try {
      const res = await fetch("/api/reports/monthly-tax", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, month, mode: "recompute" }),
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "monthly_tax_generate_failed"));
      }
      const data = (await res.json()) as { dreFollowUp?: TaxReportDreFollowUp };
      setFixedCostsChanged(false);
      await loadReport();
      toast.success("Relatório recalculado com as vendas salvas.");
      notifyDreFollowUp(data.dreFollowUp);
    } catch (e) {
      setError({
        title: ERROR_TITLE.recalc,
        message: e instanceof Error ? e.message : "Erro ao recalcular relatório",
      });
    } finally {
      setActionOverlay(null);
    }
  }, [year, month, loadReport, notifyDreFollowUp]);

  /** Atualiza só o imposto do DRE do mês com esta versão do relatório. */
  const refreshDreTax = useCallback(async () => {
    setActionOverlay({
      title: `Atualizando o imposto do DRE de ${TAX_REPORT_MONTH_NAMES[month - 1]?.toLowerCase() ?? month}/${year}`,
      message: "Aplicando o % de cada produto deste relatório à receita do mês no DRE.",
    });
    setError(null);
    try {
      const res = await fetch("/api/dre/tax/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, month }),
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "dre_tax_refresh_failed"));
      }
      const data = (await res.json()) as { result: TaxReportDreFollowUp };
      notifyDreFollowUp(data.result);
      await loadReport();
    } catch (e) {
      setError({
        title: ERROR_TITLE.dre,
        message: e instanceof Error ? e.message : "Erro ao atualizar o DRE",
      });
    } finally {
      setActionOverlay(null);
    }
  }, [year, month, loadReport, notifyDreFollowUp]);
  const generating = generateSSE.streaming;
  // Geração ou recálculo em andamento: fechar/recarregar a aba pede confirmação.
  useBeforeUnloadGuard(generating || actionBusy);
  // Troca de mês/período. Os recálculos também recarregam, mas têm overlay próprio.
  const switchingPeriod = loading && !generating && !actionBusy;

  useEffect(() => {
    if (generateSSE.error) {
      setError({ title: ERROR_TITLE.recalc, message: generateSSE.error });
    }
  }, [generateSSE.error]);

  const generateReport = useCallback(
    async () => {
      generationCompleted.current = false;
      revenueBeforeGeneration.current = report?.consolidado.faturamento ?? null;
      setGenerateProgress({
        phase: "orders",
        message: "Iniciando geração do relatório…",
      });
      setError(null);
      const closedCleanly = await generateSSE.start("/api/reports/monthly-tax", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, month, force: true, stream: true }),
      });
      setTimeout(() => setGenerateProgress(null), 400);
      // Fechou sem evento final (ex.: a função foi encerrada no meio): pode ou
      // não ter gravado. A tela mostra o que está no banco e diz como conferir.
      // Recarrega antes do aviso, porque `loadReport` limpa o erro.
      if (closedCleanly && !generationCompleted.current) {
        await loadReport();
        setError({
          title: ERROR_TITLE.recalc,
          message: TAX_REPORT_INTERRUPTED_MESSAGE,
        });
      }
    },
    [year, month, generateSSE, report, loadReport],
  );

  const labelFor = useCallback(
    (m: number) => `${TAX_REPORT_MONTH_NAMES[m - 1]?.toLowerCase() ?? m}/${year}`,
    [year],
  );
  const { requestConfirm, dialogProps: confirmDialogProps } = useTaxRecalcConfirm({
    year,
    labelFor,
    onConfirmed: (kind) => {
      if (kind === "refresh") void refreshDreTax();
      else void recomputeSaved();
    },
  });

  useEffect(() => {
    // Idem: relatório do ano/mês inicial já vem via prop.
    if (skipNextReportFetch.current) {
      skipNextReportFetch.current = false;
      return;
    }
    void loadReport();
  }, [loadReport]);

  const years = useMemo(() => {
    const current = now.year;
    return [current - 1, current, current + 1];
  }, [now.year]);

  const yearOptions = useMemo(
    () =>
      years.map((y) => ({
        value: String(y),
        label: String(y),
      })),
    [years],
  );

  const monthOptions = useMemo(
    () =>
      TAX_REPORT_MONTH_NAMES.map((name, index) => ({
        value: String(index + 1),
        label: name,
      })),
    [],
  );

  const skuPathFor = useCallback(
    (sku: string) =>
      isPeriodMode
        ? taxReportSkuPeriodPath(fromDate, toDate, sku)
        : taxReportSkuPath(year, month, sku),
    [isPeriodMode, fromDate, toDate, year, month],
  );

  const filteredSkuRows = useMemo(
    () =>
      filterByItemListSearch(report?.porSku ?? [], searchQuery, (row) => ({
        sku: row.sku,
        extra: [
          String(row.quantidadeVendas),
          String(row.unidadesVendidas),
          String(row.receitaTotal),
        ],
      })),
    [report?.porSku, searchQuery],
  );

  const periodLabel =
    report?.periodFrom && report.periodTo
      ? `${formatYmdBr(report.periodFrom)} – ${formatYmdBr(report.periodTo)}`
      : report
        ? `${TAX_REPORT_MONTH_NAMES[report.month - 1]}/${report.year}`
        : "";
  const fixedCostProrated =
    report?.consolidado.creditoCustosFixosBaseCreditavel !=
    report?.consolidado.creditoCustosFixosBaseRegistrada;

  if (companyTaxRegime && companyTaxRegime !== "LUCRO_REAL") {
    return (
      <Card className="p-6 text-center">
        <Scale className="mx-auto size-8 text-[var(--muted-foreground)]" aria-hidden />
        <h2 className="mt-3 text-sm font-semibold">
          Relatório Tributário Mensal não disponível para Simples Nacional
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--muted-foreground)]">
          Esta apuração por venda e SKU (débito/crédito de ICMS, PIS/COFINS) é
          específica do regime Lucro Real. Empresas no Simples pagam um DAS
          único mensal — essa funcionalidade está prevista para uma versão
          futura.
        </p>
      </Card>
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
      <TaxRecalcConfirmDialog {...confirmDialogProps} />
      {generating && generateProgress ? (
        <TaxReportGenerationOverlay
          progress={generateProgress}
          note="Se este mês já tem DRE, o imposto dele é atualizado no fim."
        />
      ) : actionOverlay ? (
        <TaxActionOverlay
          title={actionOverlay.title}
          message={actionOverlay.message}
        />
      ) : null}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-[var(--border)] bg-[var(--muted)]/10 px-3 py-2">
          <div className="flex rounded-lg border border-[var(--border)] bg-[var(--background)] p-0.5">
            <Button
              type="button"
              size="sm"
              variant={!isPeriodMode ? "default" : "ghost"}
              className="h-8 rounded-md px-3 text-xs"
              disabled={loading || generating}
              onClick={switchToMonth}
            >
              Mês
            </Button>
            <Button
              type="button"
              size="sm"
              variant={isPeriodMode ? "default" : "ghost"}
              className="h-8 rounded-md px-3 text-xs"
              disabled={loading || generating}
              onClick={switchToPeriod}
            >
              Período
            </Button>
          </div>

          {isPeriodMode ? (
            <>
              <div>
                <label className="mb-1 block text-xs text-[var(--muted-foreground)]">
                  Período
                </label>
                <DateRangePicker
                  fromYmd={fromDate}
                  toYmd={toDate}
                  disabled={loading}
                  maxDays={90}
                  onChange={(from, to) => {
                    setRangePreset("custom");
                    setFromDate(from);
                    setToDate(to);
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={rangePreset === 7 ? "default" : "outline"}
                  size="sm"
                  className="h-[38px]"
                  disabled={loading}
                  onClick={() => applyPreset(7)}
                >
                  Últimos 7 dias
                </Button>
                <Button
                  type="button"
                  variant={rangePreset === 15 ? "default" : "outline"}
                  size="sm"
                  className="h-[38px]"
                  disabled={loading}
                  onClick={() => applyPreset(15)}
                >
                  Últimos 15 dias
                </Button>
                <Button
                  type="button"
                  variant={rangePreset === 30 ? "default" : "outline"}
                  size="sm"
                  className="h-[38px]"
                  disabled={loading}
                  onClick={() => applyPreset(30)}
                >
                  Últimos 30 dias
                </Button>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => void loadReport()}
              >
                <RefreshCw className={cn("mr-2 size-4", loading && "animate-spin")} />
                Atualizar
              </Button>
            </>
          ) : (
            <>
              <FormSelect
                id="tax-report-year"
                label="Ano"
                value={String(year)}
                onValueChange={(value) => setYear(Number(value))}
                options={yearOptions}
                disabled={generating}
                triggerClassName="w-[7.5rem]"
              />
              <FormSelect
                id="tax-report-month"
                label="Mês"
                value={String(month)}
                onValueChange={(value) => setMonth(Number(value))}
                options={monthOptions}
                disabled={generating}
                triggerClassName="w-[10.5rem]"
              />
              <Button
                type="button"
                disabled={loading || generating}
                onClick={() => void generateReport()}
              >
                <RefreshCw className={cn("mr-2 size-4", generating && "animate-spin")} />
                Recalcular
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFixedCostModalOpen(true)}
              >
                <Wallet className="mr-2 size-4" />
                Custos fixos
              </Button>
            </>
          )}
        </div>

        {!isPeriodMode ? (
          <TaxFixedCostsModal
            open={fixedCostModalOpen}
            year={year}
            month={month}
            items={fixedCostItems}
            onClose={() => setFixedCostModalOpen(false)}
            onChanged={() => {
              void loadFixedCostItems();
              if (report) setFixedCostsChanged(true);
            }}
          />
        ) : null}

        {error ? (
          <UserFeedback title={error.title}>{error.message}</UserFeedback>
        ) : null}

        {switchingPeriod ? (
          <MonthlyTaxReportBodySkeleton
            label={
              isPeriodMode
                ? "Carregando o período…"
                : `Carregando ${monthLabel}/${year}…`
            }
          />
        ) : null}

        {isPeriodMode && missingMonths.length > 0 ? (
          <UserFeedback tone="warning" title="Período incompleto">
            Sem relatório gerado para{" "}
            {missingMonths
              .map((m) => `${TAX_REPORT_MONTH_NAMES[m.month - 1]}/${m.year}`)
              .join(", ")}
            . Parte do período pode estar incompleta — calcule esses meses no
            modo “Mês” com o botão Recalcular.
          </UserFeedback>
        ) : null}

        {!report && !loading && !generating && !error ? (
          <Card className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-[var(--primary)]/10 text-[var(--primary)]">
              <FileSearch className="size-5" aria-hidden />
            </span>
            <div>
              <p className="text-sm font-semibold">
                {isPeriodMode
                  ? "Nenhum dado no período"
                  : `${TAX_REPORT_MONTH_NAMES[month - 1]}/${year} ainda não calculado`}
              </p>
              <p className="mx-auto mt-1 max-w-md text-sm text-[var(--muted-foreground)]">
                {isPeriodMode
                  ? "Calcule os meses deste período no modo “Mês” (botão Recalcular) para vê-los aqui."
                  : "O Recalcular busca do zero os pedidos pagos no Mercado Livre e calcula os impostos venda a venda."}
              </p>
            </div>
            {!isPeriodMode ? (
              <Button type="button" onClick={() => void generateReport()}>
                <RefreshCw className="mr-2 size-4" />
                Recalcular
              </Button>
            ) : null}
          </Card>
        ) : null}

        {report && !switchingPeriod && !isPeriodMode && fixedCostsChanged ? (
          <UserFeedback tone="warning" title="Custos fixos alterados">
            <span className="block">
              O relatório de {monthLabel} ainda usa os custos fixos anteriores.
              Atualizar refaz o cálculo com as vendas já salvas, sem buscar
              nada no Mercado Livre.
            </span>
            <Button
              type="button"
              size="sm"
              className="mt-2"
              disabled={actionBusy || generating}
              onClick={() => requestConfirm("recompute", [month])}
            >
              Atualizar cálculo
            </Button>
          </UserFeedback>
        ) : null}

        {report && !switchingPeriod && !isPeriodMode && reportStatus ? (
          <TaxReportStatusBanner
            status={reportStatus}
            report={report}
            monthLabel={monthLabel}
            busy={actionBusy || generating}
            onRecompute={() => requestConfirm("recompute", [month])}
            onRegenerate={() => void generateReport()}
          />
        ) : null}

        {report && !switchingPeriod ? (
          <>
            <Card className="overflow-hidden p-0">
              <div className="grid gap-0 md:grid-cols-[1fr_auto]">
                <div className="p-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                          Faturamento
                        </p>
                        <Badge variant="muted">{periodLabel}</Badge>
                      </div>
                      <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
                        {formatFinancialMoney(report.consolidado.faturamento)}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                        Receita bruta das vendas pagas incluídas na apuração
                      </p>
                    </div>
                    <TaxMonthKpi report={report} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <MetaChip>
                      {report.meta.pedidosProcessados.toLocaleString("pt-BR")} pedidos
                    </MetaChip>
                    <MetaChip>
                      {report.porSku.length.toLocaleString("pt-BR")} SKUs
                    </MetaChip>
                    <MetaChip>Origem {report.meta.originUf}</MetaChip>
                    {report.meta.semBillingInfo > 0 ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" className="rounded-md">
                            <Badge variant="warning" dot>
                              {report.meta.semBillingInfo} sem dados do comprador
                            </Badge>
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                          Pedidos sem billing_info no Mercado Livre: UF de
                          destino e tipo de comprador foram estimados.
                        </TooltipContent>
                      </Tooltip>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-3 border-t border-[var(--border)] bg-[var(--muted)]/25 p-5 md:min-w-[17rem] md:border-t-0 md:border-l">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                      <Wallet className="size-3.5" aria-hidden />
                      Crédito de custos fixos
                    </p>
                    {report.consolidado.creditoCustosFixosTotal ? (
                      <>
                        <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-800 dark:text-emerald-300">
                          {formatFinancialMoney(
                            report.consolidado.creditoCustosFixosTotal,
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                          {!isPeriodMode && fixedCostProrated ? (
                            <>
                              Mês em andamento: base rateada{" "}
                              {formatFinancialMoney(
                                report.consolidado.creditoCustosFixosBaseCreditavel ?? 0,
                              )}{" "}
                              de{" "}
                              {formatFinancialMoney(
                                report.consolidado.creditoCustosFixosBaseRegistrada ?? 0,
                              )}{" "}
                              × 9,25%
                            </>
                          ) : !isPeriodMode ? (
                            <>
                              Base{" "}
                              {formatFinancialMoney(
                                report.consolidado.creditoCustosFixosBaseRegistrada ?? 0,
                              )}{" "}
                              × 9,25% · já incluído na margem
                            </>
                          ) : (
                            "Soma dos meses do período · já incluído na margem"
                          )}
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                        Nenhum custo fixo com crédito
                        {isPeriodMode ? " no período." : " neste mês."}
                      </p>
                    )}
                  </div>
                  {!isPeriodMode ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="self-start"
                      onClick={() => setFixedCostModalOpen(true)}
                    >
                      {report.consolidado.creditoCustosFixosTotal
                        ? "Gerenciar custos fixos"
                        : "Adicionar custos fixos"}
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="flex items-start gap-2 border-t border-[var(--border)] px-5 py-2.5 text-xs text-[var(--muted-foreground)]">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <div className="space-y-1">
                  <p>
                    Estimativa gerencial (Lucro Real), calculada venda a venda com
                    UF de destino e tipo de comprador. Não substitui a apuração
                    contábil oficial (LALUR/e-Lalur).{" "}
                    {report.periodFrom && report.periodTo ? null : (
                      <>
                        Gerado em{" "}
                        {formatDateTimeBr(report.meta.geradoEm)}
                        {report.meta.origemCalculo === "dados_salvos" &&
                        report.meta.pedidosBuscadosEm ? (
                          <>
                            {" "}com as vendas buscadas em{" "}
                            {formatDateTimeBr(report.meta.pedidosBuscadosEm)}
                          </>
                        ) : null}
                        .
                      </>
                    )}
                  </p>
                  {!isPeriodMode && reportStatus ? (
                    <TaxReportDreLine
                      status={reportStatus}
                      monthLabel={monthLabel}
                      busy={actionBusy || generating}
                      onRefreshDre={() => requestConfirm("refresh", [month])}
                    />
                  ) : null}
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Scale className="size-4" />
                  Por SKU
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Clique no SKU para ver as vendas
                </p>
              </div>
              <ItemListSearch
                value={searchQuery}
                onChange={setSearchQuery}
                filteredCount={filteredSkuRows.length}
                totalCount={report.porSku.length}
                placeholder="Buscar por SKU, vendas, unidades ou receita…"
                entitySingular="SKU"
                entityPlural="SKUs"
                className="mb-3"
              />
              <TaxReportSkuTable
                rows={filteredSkuRows}
                searchQuery={searchQuery}
                totalCount={report.porSku.length}
                skuPathFor={skuPathFor}
              />
            </Card>
          </>
        ) : null}
      </div>
    </TooltipProvider>
  );
}
