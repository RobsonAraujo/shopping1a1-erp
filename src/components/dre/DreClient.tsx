"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CalendarRange,
  ChevronDown,
  Download,
  FileCheck2,
  FolderPlus,
  HelpCircle,
  MousePointerClick,
  Plus,
  Scale,
  Settings2,
  SquarePen,
  Upload,
} from "lucide-react";
import {
  DreCostItemsModal,
  type DreCostItemChange,
} from "@/components/dre/DreFixedCostsModal";
import { DreOverview } from "@/components/dre/DreOverview";
import { DreProductCostLevelingModal } from "@/components/dre/cost-leveling/DreProductCostLevelingModal";
import { DreSyncOverlay } from "@/components/dre/sync/DreSyncOverlay";
import { DreYearTable } from "@/components/dre/year-table/DreYearTable";
import { DreReconciliationModal } from "@/components/dre/reconciliation/DreReconciliationModal";
import { formatReconciledAt } from "@/components/dre/year-table/DreYearTableShared";
import {
  dreRecalcCostKey,
  dreRecalcLineKey,
  DreRecalcProvider,
  type DreRecalc,
} from "@/components/dre/sync/dre-recalc";
import { useDreSync } from "@/components/dre/sync/use-dre-sync";
import { useDreTaxActions } from "@/components/dre/sync/use-dre-tax-actions";
import { TaxRecalcConfirmDialog } from "@/components/relatorio-tributario/TaxRecalcConfirmDialog";
import {
  TaxActionOverlay,
  TaxReportGenerationOverlay,
} from "@/components/relatorio-tributario/TaxReportGenerationOverlay";
import { useBeforeUnloadGuard } from "@/hooks/use-before-unload-guard";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { UserFeedback } from "@/components/ui/user-feedback";
import { readApiError } from "@/lib/api/api-client-error";
import {
  formatFinancialMoney,
} from "@/lib/pricing/financial-margin";
import type { DreEditableLineKey } from "@/lib/dre/dre-calculations";
import { downloadDreYearCsv } from "@/lib/dre/table/dre-export-csv";
import {
  dreEditableLineLabel,
  type DreVisibilitySettings,
} from "@/lib/dre/table/dre-table-rows";
import type { DreYearView } from "@/lib/dre/dre-year-data";
import { getZonedYearMonth } from "@/lib/mercadolibre/orders/revenue-periods";
import { cn } from "@/lib/utils";

const HELP_TONE_CLASS: Record<string, string> = {
  primary: "bg-[var(--primary)]/10 text-[var(--primary)]",
  rose: "bg-rose-50 text-rose-600",
  amber: "bg-amber-50 text-amber-600",
  violet: "bg-violet-50 text-violet-600",
  emerald: "bg-emerald-50 text-emerald-600",
};

const HELP_TIPS: Array<{
  icon: typeof MousePointerClick;
  tone: string;
  title: string;
  description: string;
}> = [
  {
    icon: MousePointerClick,
    tone: "primary",
    title: "Um clique",
    description: "no valor abre o detalhamento.",
  },
  {
    icon: SquarePen,
    tone: "violet",
    title: "Dois cliques",
    description: "editam a célula. Enter salva, Esc cancela.",
  },
  {
    icon: CalendarRange,
    tone: "amber",
    title: "Cabeçalho do mês",
    description: "ou as pílulas acima focam aquele período nos cards.",
  },
  {
    icon: FolderPlus,
    tone: "emerald",
    title: "Cadastrar",
    description: "cria o item; o valor entra com dois cliques na tabela.",
  },
  {
    icon: FileCheck2,
    tone: "rose",
    title: "Conciliar ML",
    description:
      "aplica a planilha oficial Por Vendas. Use depois de sincronizar — a API de faturamento pode oscilar.",
  },
];

export function DreClient({
  initialYear,
  initialData,
  initialDisplaySettings,
}: {
  initialYear: number;
  initialData: DreYearView;
  initialDisplaySettings: DreVisibilitySettings;
}) {
  const currentYear = useMemo(() => getZonedYearMonth().year, []);
  const [year, setYear] = useState(initialYear);
  const [data, setData] = useState<DreYearView | null>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(true);
  const toggleShowDetails = useCallback(
    () => setShowDetails((v) => !v),
    [],
  );
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  // As 7 Sheets abaixo (5 modais de custo + nivelamento + conciliação) nunca
  // abrem ao mesmo tempo — a exclusão mútua hoje é garantida pelo overlay
  // modal do Radix Sheet (cada trigger fecha o teclado/mouse do resto da
  // página), não por lógica de estado. Um único `activeModal` remove a
  // possibilidade de dois ficarem "abertos" ao mesmo tempo no estado, sem
  // mudar nenhum comportamento observável.
  const [activeModal, setActiveModal] = useState<
    | "fixedCosts"
    | "operational"
    | "investment"
    | "nonOperationalOut"
    | "nonOperationalIn"
    | "leveling"
    | "reconcile"
    | null
  >(null);
  /** Marca visual "ajustado" + restore — só na sessão atual (some no reload). */
  const [sessionAdjustedByMonth, setSessionAdjustedByMonth] = useState<
    Record<number, DreEditableLineKey[]>
  >({});
  /** Edição manual gravando: a coluna do mês fica borrada até o ano voltar. */
  const [recalc, setRecalc] = useState<DreRecalc | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [cadastroOpen, setCadastroOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [displaySettings, setDisplaySettings] =
    useState<DreVisibilitySettings>(initialDisplaySettings);
  /** Mês aberto no modal de conciliação e, se for legado, o import a revisar. */
  const [reconcileTarget, setReconcileTarget] = useState<{
    month: number;
    reviewImportId: string | null;
  } | null>(null);
  /** Ano inicial já chega via prop (carregado no servidor) — só refaz a busca
   * quando o usuário troca o ano. */
  const skipNextYearFetch = useRef(true);

  const yearOptions = useMemo(
    () =>
      [currentYear - 1, currentYear, currentYear + 1].map((y) => ({
        value: String(y),
        label: String(y),
      })),
    [currentYear],
  );

  const viewData = useMemo((): DreYearView | null => {
    if (!data) return null;
    return {
      ...data,
      months: data.months.map((month) => ({
        ...month,
        manuallyEditedLineKeys: sessionAdjustedByMonth[month.month] ?? [],
      })),
    };
  }, [data, sessionAdjustedByMonth]);

  const loadYear = useCallback(async (targetYear: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/dre?year=${targetYear}`);
      if (!res.ok) {
        setError(await readApiError(res, "dre_load_failed"));
        return;
      }
      setData((await res.json()) as DreYearView);
    } catch {
      setError("Falha de rede ao carregar o DRE. Verifique sua conexão.");
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Abre a conciliação de um mês. Mês em revisão (legado) abre direto a
   * revisão do import salvo, sem pedir planilha de novo.
   */
  const openReconcile = useCallback(
    (month?: number | null) => {
      const months = data?.months ?? [];
      const target =
        month ??
        months.find((item) => item.isCurrentMonth)?.month ??
        months.find((item) => !item.isFutureMonth)?.month ??
        1;
      const row = months.find((item) => item.month === target);
      setReconcileTarget({
        month: target,
        reviewImportId:
          row?.reconciliation.status === "review"
            ? row.reconciliation.reviewImportId
            : null,
      });
      setActiveModal("reconcile");
    },
    [data],
  );

  const {
    syncingMonths,
    syncingMonthMessages,
    syncingAll,
    syncConfirm,
    setSyncConfirm,
    preserveAdjustmentIds,
    setPreserveAdjustmentIds,
    keepReconciliation,
    setKeepReconciliation,
    syncConfirmMonthView,
    syncAdjustments,
    requestSyncMonth,
    syncAffectedMonths,
    cancelSyncingMonths,
    togglePreserveAdjustment,
    confirmSyncOverwrite,
  } = useDreSync({
    year,
    data,
    setData,
    setSessionAdjustedByMonth,
    loadYear,
    setError,
    onRequestReconcile: openReconcile,
    onRequestTaxAction: (month, action) => runTaxActionRef.current?.(month, action),
  });

  const {
    taxOperation,
    taxBusyMonths,
    cancelTaxOperation,
    requestTaxAction,
    requestRecomputeReports,
    confirmDialogProps,
    labelFor: taxMonthLabel,
  } = useDreTaxActions({ year, setData, loadYear, setError, requestSyncMonth });
  // Sync, recálculo ou edição gravando: fechar/recarregar a aba pede confirmação.
  useBeforeUnloadGuard(
    syncingMonths.size > 0 || taxOperation !== null || recalc !== null,
  );
  // O toast pós-sync (dentro de useDreSync) chama a ação do imposto: ref evita
  // a dependência circular entre os dois hooks.
  const runTaxActionRef = useRef(requestTaxAction);
  useEffect(() => {
    runTaxActionRef.current = requestTaxAction;
  }, [requestTaxAction]);
  /** Último `data` para callbacks que rodam depois de um sync em lote. */
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    if (skipNextYearFetch.current) {
      skipNextYearFetch.current = false;
      return;
    }
    void loadYear(year);
  }, [year, loadYear]);

  useEffect(() => {
    setSelectedMonth(null);
    setSessionAdjustedByMonth({});
  }, [year]);

  const toggleDisplaySetting = useCallback(
    (key: keyof DreVisibilitySettings) => {
      const previous = displaySettings;
      const next = { ...previous, [key]: !previous[key] };
      setDisplaySettings(next);
      void (async () => {
        try {
          const res = await fetch("/api/dre/display-settings", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ [key]: next[key] }),
          });
          if (!res.ok) throw new Error("dre_display_settings_update_failed");
          // Sincroniza com o valor persistido — evita ficar num estado
          // otimista que o servidor nunca gravou (ex.: sessão expirada).
          setDisplaySettings((await res.json()) as DreVisibilitySettings);
        } catch {
          setDisplaySettings(previous);
          setError(
            "Não foi possível salvar essa preferência de exibição. Tente novamente.",
          );
        }
      })();
    },
    [displaySettings],
  );

  useEffect(() => {
    if (!error) return;
    const timeout = setTimeout(() => setError(null), 8000);
    return () => clearTimeout(timeout);
  }, [error]);

  const updateSessionAdjustedAfterEdit = useCallback(
    (
      month: number,
      lineKey: DreEditableLineKey,
      yearView: DreYearView,
    ) => {
      const serverKeys =
        yearView.months.find((m) => m.month === month)
          ?.manuallyEditedLineKeys ?? [];
      setSessionAdjustedByMonth((prev) => {
        const nextKeys = new Set(prev[month] ?? []);
        if (serverKeys.includes(lineKey)) nextKeys.add(lineKey);
        else nextKeys.delete(lineKey);
        return { ...prev, [month]: [...nextKeys] };
      });
    },
    [],
  );

  /** Aplica create/update/delete de um item de custo na lista local
   * correspondente à seção — evita `loadYear(year)` (recomputa os 12 meses
   * do DRE) por causa de renomear/cadastrar/remover 1 item de custo. */
  const applyCostItemChange = useCallback(
    (
      key:
        | "costItems"
        | "operationalCostItems"
        | "investmentCostItems"
        | "nonOperationalOutItems"
        | "nonOperationalInItems",
      change: DreCostItemChange,
    ) => {
      setData((prev) => {
        if (!prev) return prev;
        const list = prev[key];
        const nextList =
          change.type === "deleted"
            ? list.filter((i) => i.id !== change.id)
            : list.some((i) => i.id === change.item.id)
              ? list.map((i) => (i.id === change.item.id ? change.item : i))
              : [...list, change.item];
        return { ...prev, [key]: nextList };
      });
    },
    [],
  );

  const handleManualCostChange = useCallback(
    async (costItemId: string, month: number, amount: number | null) => {
      setError(null);
      setRecalc({ month, editedKey: dreRecalcCostKey(costItemId) });
      try {
        const res = await fetch("/api/dre/cost-values", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ costItemId, year, month, amount }),
        });
        if (!res.ok) {
          setError(await readApiError(res, "dre_cost_value_failed"));
          return;
        }
        const json = (await res.json()) as { year?: DreYearView };
        if (json.year) {
          setData(json.year);
        }
      } catch {
        setError("Falha de rede ao salvar o valor.");
      } finally {
        setRecalc(null);
      }
    },
    [year],
  );

  const handleLineChange = useCallback(
    async (lineKey: DreEditableLineKey, month: number, amount: number) => {
      setError(null);
      setRecalc({ month, editedKey: dreRecalcLineKey(lineKey) });
      try {
        const res = await fetch("/api/dre/lines", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ year, month, lineKey, amount }),
        });
        if (!res.ok) {
          setError(await readApiError(res, "dre_line_patch_failed"));
          return;
        }
        const json = (await res.json()) as { year?: DreYearView };
        if (json.year) {
          setData(json.year);
          updateSessionAdjustedAfterEdit(month, lineKey, json.year);
        }
      } catch {
        setError("Falha de rede ao salvar o valor.");
      } finally {
        setRecalc(null);
      }
    },
    [year, updateSessionAdjustedAfterEdit],
  );

  const handleLineRestore = useCallback(
    async (lineKey: DreEditableLineKey, month: number) => {
      setError(null);
      setRecalc({ month, editedKey: null });
      try {
        const res = await fetch("/api/dre/lines", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            year,
            month,
            lineKey,
            action: "restore",
          }),
        });
        if (!res.ok) {
          setError(await readApiError(res, "dre_line_patch_failed"));
          return;
        }
        const json = (await res.json()) as { year?: DreYearView };
        if (json.year) {
          setData(json.year);
          setSessionAdjustedByMonth((prev) => ({
            ...prev,
            [month]: (prev[month] ?? []).filter((key) => key !== lineKey),
          }));
        }
      } catch {
        setError("Falha de rede ao restaurar o valor.");
      } finally {
        setRecalc(null);
      }
    },
    [year],
  );

  /**
   * Depois de conciliar/descartar: as linhas conciliadas deixam de ser
   * "ajustadas" — mantém na marca da sessão só o que o servidor ainda
   * considera ajuste manual.
   */
  const handleReconciliationChanged = useCallback(
    (yearView: DreYearView, month: number) => {
      setData(yearView);
      const serverKeys =
        yearView.months.find((m) => m.month === month)
          ?.manuallyEditedLineKeys ?? [];
      setSessionAdjustedByMonth((prev) => {
        if (!(month in prev)) return prev;
        return {
          ...prev,
          [month]: prev[month].filter((key) => serverKeys.includes(key)),
        };
      });
    },
    [],
  );

  const syncConfirmMonthLabel =
    syncConfirm !== null
      ? (syncConfirmMonthView?.label ?? `mês ${syncConfirm}`)
      : null;
  const syncConfirmReconciliation =
    syncConfirmMonthView?.reconciliation.status === "reconciled"
      ? syncConfirmMonthView.reconciliation
      : null;

  return (
    <TooltipProvider delayDuration={200}>
      {syncingMonths.size > 0 ? (
        <DreSyncOverlay
          year={year}
          syncingAll={syncingAll}
          items={[...syncingMonths]
            .sort((a, b) => a - b)
            .map((month) => ({
              month,
              message: syncingMonthMessages[month] ?? "Sincronizando…",
            }))}
          onCancel={cancelSyncingMonths}
        />
      ) : null}
      {taxOperation?.kind === "regenerate" ? (
        <TaxReportGenerationOverlay
          title={`Recalculando o tributário de ${taxMonthLabel(taxOperation.month)}`}
          progress={taxOperation.progress}
          note="Buscando os pedidos no Mercado Livre e recalculando o imposto venda a venda — meses com muitos pedidos levam alguns minutos. No fim, o imposto do DRE do mês é atualizado. Cancelar antes de “Salvando” não altera nada."
          onCancel={cancelTaxOperation}
        />
      ) : taxOperation?.kind === "recompute" ? (
        <TaxActionOverlay
          title={
            taxOperation.months.length > 1
              ? `Atualizando o cálculo do tributário (${taxOperation.months.indexOf(taxOperation.current) + 1} de ${taxOperation.months.length})`
              : `Atualizando o cálculo do tributário de ${taxMonthLabel(taxOperation.current)}`
          }
          message={`Recalculando ${taxMonthLabel(taxOperation.current)} com as vendas já salvas e atualizando o imposto do DRE — sem buscar nada no Mercado Livre.`}
        />
      ) : taxOperation?.kind === "refresh" ? (
        <TaxActionOverlay
          title={`Atualizando o imposto de ${taxMonthLabel(taxOperation.month)}`}
          message="Aplicando o % de cada produto do relatório tributário salvo à receita do mês."
        />
      ) : null}
      <div className="space-y-5 [&_button]:cursor-pointer [&_a]:cursor-pointer [&_[role=button]]:cursor-pointer [&_label]:cursor-pointer">
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-2">
            <FormSelect
              id="dre-year"
              label="Ano"
              value={String(year)}
              onValueChange={(value) => setYear(Number(value))}
              options={yearOptions}
              triggerClassName="h-10 w-[7rem] rounded-xl text-sm"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-10 gap-1.5 rounded-xl text-xs"
              onClick={() => setHelpOpen((open) => !open)}
            >
              <HelpCircle className="size-3.5" aria-hidden />
              Como usar
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Popover open={cadastroOpen} onOpenChange={setCadastroOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 gap-1.5 rounded-xl"
                >
                  <Plus className="size-3.5" aria-hidden />
                  Cadastrar
                  <ChevronDown className="size-3.5 opacity-60" aria-hidden />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-1.5" align="end">
                <div className="flex flex-col">
                  <button
                    type="button"
                    className="cursor-pointer rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--muted)]"
                    onClick={() => {
                      setCadastroOpen(false);
                      setActiveModal("operational");
                    }}
                  >
                    Custos operacionais
                  </button>
                  <button
                    type="button"
                    className="cursor-pointer rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--muted)]"
                    onClick={() => {
                      setCadastroOpen(false);
                      setActiveModal("fixedCosts");
                    }}
                  >
                    Custos fixos
                  </button>
                  <button
                    type="button"
                    className="cursor-pointer rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--muted)]"
                    onClick={() => {
                      setCadastroOpen(false);
                      setActiveModal("investment");
                    }}
                  >
                    Investimentos
                  </button>
                  <div className="my-1 border-t border-[var(--border)]" />
                  <p className="px-3 pb-1 pt-0.5 text-[11px] font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                    Despesas não operacionais
                  </p>
                  <button
                    type="button"
                    className="cursor-pointer rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--muted)]"
                    onClick={() => {
                      setCadastroOpen(false);
                      setActiveModal("nonOperationalOut");
                    }}
                  >
                    Saídas não operacionais
                  </button>
                  <button
                    type="button"
                    className="cursor-pointer rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--muted)]"
                    onClick={() => {
                      setCadastroOpen(false);
                      setActiveModal("nonOperationalIn");
                    }}
                  >
                    Entradas não operacionais
                  </button>
                </div>
              </PopoverContent>
            </Popover>
            <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 gap-1.5 rounded-xl"
                  aria-label="Configurações de exibição do DRE"
                >
                  <Settings2 className="size-3.5" aria-hidden />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-3" align="end">
                <p className="text-xs font-medium text-[var(--foreground)]">
                  Categorias exibidas
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
                  Some só da tela — os valores continuam calculados por baixo.
                </p>
                <div className="mt-3 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="dre-show-investments"
                      className="text-sm text-[var(--foreground)]"
                    >
                      Investimentos
                    </label>
                    <Switch
                      id="dre-show-investments"
                      checked={displaySettings.showInvestments}
                      onCheckedChange={() =>
                        toggleDisplaySetting("showInvestments")
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="dre-show-non-operational-out"
                      className="text-sm text-[var(--foreground)]"
                    >
                      Saídas não operacionais
                    </label>
                    <Switch
                      id="dre-show-non-operational-out"
                      checked={displaySettings.showNonOperationalOut}
                      onCheckedChange={() =>
                        toggleDisplaySetting("showNonOperationalOut")
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="dre-show-non-operational-in"
                      className="text-sm text-[var(--foreground)]"
                    >
                      Entradas não operacionais
                    </label>
                    <Switch
                      id="dre-show-non-operational-in"
                      checked={displaySettings.showNonOperationalIn}
                      onCheckedChange={() =>
                        toggleDisplaySetting("showNonOperationalIn")
                      }
                    />
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 gap-1.5 rounded-xl"
              onClick={() => setActiveModal("leveling")}
            >
              <Scale className="size-3.5" aria-hidden />
              Nivelar custos
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 gap-1.5 rounded-xl"
              disabled={!data || loading}
              onClick={() => {
                if (!data) return;
                downloadDreYearCsv(data, showDetails, displaySettings);
              }}
            >
              <Download className="size-3.5" aria-hidden />
              CSV
            </Button>
            <div
              className="mx-1 hidden h-6 w-px bg-[var(--border)] sm:block"
              aria-hidden
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  className="h-10 gap-1.5 rounded-xl"
                  disabled={!data || loading}
                  onClick={() => openReconcile(selectedMonth)}
                >
                  <Upload className="size-3.5" aria-hidden />
                  Conciliar ML
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                A API de faturamento do Mercado Livre pode oscilar. A planilha
                oficial Por Vendas é a fonte da verdade do mês.
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {helpOpen ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 py-3">
            <p className="text-sm font-medium text-[var(--foreground)]">
              Atalhos da grade
            </p>
            <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              {HELP_TIPS.map((tip) => {
                const Icon = tip.icon;
                return (
                  <li key={tip.title} className="flex items-start gap-2.5">
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-lg",
                        HELP_TONE_CLASS[tip.tone],
                      )}
                      aria-hidden
                    >
                      <Icon className="size-4" />
                    </span>
                    <p className="pt-1 text-sm leading-relaxed text-[var(--muted-foreground)]">
                      <span className="font-medium text-[var(--foreground)]">
                        {tip.title}
                      </span>{" "}
                      {tip.description}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {viewData ? (
          <DreOverview
            data={viewData}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            onReviewReconciliation={openReconcile}
          />
        ) : null}

        {error ? (
          <UserFeedback onDismiss={() => setError(null)}>{error}</UserFeedback>
        ) : null}

        {loading && !data ? (
          <p className="text-sm text-[var(--muted-foreground)]">Carregando…</p>
        ) : null}

        {viewData ? (
          <DreRecalcProvider value={recalc}>
            <DreYearTable
              data={viewData}
              visibility={displaySettings}
              showDetails={showDetails}
              onToggleDetails={toggleShowDetails}
              selectedMonth={selectedMonth}
              onSelectedMonthChange={setSelectedMonth}
              syncingMonths={syncingMonths}
              syncingMonthMessages={syncingMonthMessages}
              onSyncMonth={requestSyncMonth}
              onReconcileMonth={openReconcile}
              onTaxAction={requestTaxAction}
              taxBusyMonths={taxBusyMonths}
              onLineChange={handleLineChange}
              onLineRestore={handleLineRestore}
              onFixedCostChange={handleManualCostChange}
              onOperationalCostChange={handleManualCostChange}
              onInvestmentCostChange={handleManualCostChange}
              onNonOperationalOutChange={handleManualCostChange}
              onNonOperationalInChange={handleManualCostChange}
            />
          </DreRecalcProvider>
        ) : null}

        <DreCostItemsModal
          open={activeModal === "fixedCosts"}
          section="fixed"
          title="Cadastrar custos fixos"
          description="1) Cadastre o nome do item aqui. 2) Depois, na tabela do DRE, dê dois cliques na célula do mês para informar o valor."
          costItems={data?.costItems ?? []}
          onClose={() => setActiveModal(null)}
          onChanged={(change) => applyCostItemChange("costItems", change)}
          onError={setError}
        />
        <DreCostItemsModal
          open={activeModal === "operational"}
          section="operational"
          title="Cadastrar custos operacionais"
          description="1) Cadastre o nome do item aqui (além das linhas do ML). 2) Depois, na tabela do DRE, dê dois cliques na célula do mês para informar o valor."
          costItems={data?.operationalCostItems ?? []}
          onClose={() => setActiveModal(null)}
          onChanged={(change) => applyCostItemChange("operationalCostItems", change)}
          onError={setError}
        />
        <DreCostItemsModal
          open={activeModal === "investment"}
          section="investment"
          title="Cadastrar investimentos"
          description="1) Cadastre o nome do item aqui (ex.: marketing institucional, CAPEX). 2) Depois, na tabela do DRE, dê dois cliques na célula do mês para informar o valor. Esses itens entram após o Lucro Operacional Antes dos Investimentos."
          costItems={data?.investmentCostItems ?? []}
          onClose={() => setActiveModal(null)}
          onChanged={(change) => applyCostItemChange("investmentCostItems", change)}
          onError={setError}
        />
        <DreCostItemsModal
          open={activeModal === "nonOperationalOut"}
          section="nonOperationalOut"
          title="Cadastrar saídas não operacionais"
          description="1) Cadastre o nome do item aqui (ex.: multa, prejuízo com processo). 2) Depois, na tabela do DRE, dê dois cliques na célula do mês para informar o valor. Esses itens entram após o Lucro Operacional."
          costItems={data?.nonOperationalOutItems ?? []}
          onClose={() => setActiveModal(null)}
          onChanged={(change) => applyCostItemChange("nonOperationalOutItems", change)}
          onError={setError}
        />
        <DreCostItemsModal
          open={activeModal === "nonOperationalIn"}
          section="nonOperationalIn"
          title="Cadastrar entradas não operacionais"
          description="1) Cadastre o nome do item aqui (ex.: venda de imobilizado, reembolso). 2) Depois, na tabela do DRE, dê dois cliques na célula do mês para informar o valor. Esses itens somam ao Resultado Líquido."
          costItems={data?.nonOperationalInItems ?? []}
          onClose={() => setActiveModal(null)}
          onChanged={(change) => applyCostItemChange("nonOperationalInItems", change)}
          onError={setError}
        />
        <TaxRecalcConfirmDialog {...confirmDialogProps} />
        <DreProductCostLevelingModal
          open={activeModal === "leveling"}
          year={year}
          onClose={() => setActiveModal(null)}
          onError={setError}
          onSyncAffectedMonths={(months) => {
            void (async () => {
              await syncAffectedMonths(months);
              // O nivelamento também muda o % de imposto do tributário
              // (créditos da compra). Recalcular é só banco, e o imposto do
              // DRE acompanha.
              const withReport = months.filter((month) =>
                Boolean(
                  dataRef.current?.months.find((row) => row.month === month)
                    ?.taxStatus?.report,
                ),
              );
              if (withReport.length === 0) return;
              toast("O nivelamento também muda o imposto do tributário.", {
                description:
                  withReport.length === 1
                    ? "Atualizar o cálculo do mês afetado — sem buscar nada no Mercado Livre; o imposto do DRE acompanha."
                    : `Atualizar o cálculo dos ${withReport.length} meses afetados — sem buscar nada no Mercado Livre; o imposto do DRE acompanha.`,
                action: {
                  label: "Ver e atualizar",
                  onClick: () => requestRecomputeReports(withReport),
                },
                duration: 15_000,
              });
            })();
          }}
        />

        <AlertDialog
          open={syncConfirm !== null}
          onOpenChange={(open) => {
            if (!open) setSyncConfirm(null);
          }}
        >
          <AlertDialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <AlertDialogHeader>
              <AlertDialogTitle>
                {`Sincronizar ${syncConfirmMonthLabel}?`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {syncAdjustments.length > 0
                  ? "Há valores ajustados manualmente. Escolha o que deseja manter; o restante será atualizado com os dados do Mercado Livre."
                  : "A sincronização busca os dados do mês novamente no Mercado Livre."}{" "}
                Custos fixos, operacionais e investimentos cadastrados não são
                apagados.
              </AlertDialogDescription>
            </AlertDialogHeader>

            {syncConfirmReconciliation ? (
              <div
                className={cn(
                  "space-y-2 rounded-lg border px-3 py-2.5",
                  keepReconciliation
                    ? "border-emerald-200 bg-emerald-50/60"
                    : "border-amber-300 bg-amber-50",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="dre-sync-keep-reconciliation"
                    className="text-sm font-medium text-[var(--foreground)]"
                  >
                    Manter valores conciliados
                  </label>
                  <Switch
                    id="dre-sync-keep-reconciliation"
                    checked={keepReconciliation}
                    onCheckedChange={setKeepReconciliation}
                  />
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {keepReconciliation
                    ? `${syncConfirmReconciliation.lineKeys.length} linha(s) seguem com o valor da planilha Por Vendas${
                        syncConfirmReconciliation.reconciledAt
                          ? ` (conciliada em ${formatReconciledAt(syncConfirmReconciliation.reconciledAt)})`
                          : ""
                      }: ${syncConfirmReconciliation.lineKeys
                        .map((key) => dreEditableLineLabel(key))
                        .join(", ")}. As demais linhas são atualizadas com os dados do Mercado Livre.`
                    : "Todas as linhas voltam ao valor do Mercado Livre e o mês deixa de estar conciliado."}
                </p>
              </div>
            ) : null}

            {syncAdjustments.length > 0 ? (
              <div className="space-y-3">
                <p className="text-sm font-medium text-[var(--foreground)]">
                  Ajustes manuais
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() =>
                      setPreserveAdjustmentIds(
                        new Set(syncAdjustments.map((item) => item.id)),
                      )
                    }
                  >
                    Manter todos
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setPreserveAdjustmentIds(new Set())}
                  >
                    Não manter nenhum
                  </Button>
                </div>
                <ul className="max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border)] p-2">
                  {syncAdjustments.map((item) => {
                    const checked = preserveAdjustmentIds.has(item.id);
                    return (
                      <li key={item.id}>
                        <label
                          className={cn(
                            "flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-[var(--muted)]/50",
                            checked && "bg-[var(--accent)]/60",
                          )}
                        >
                          <input
                            type="checkbox"
                            className="size-4 accent-[var(--primary)]"
                            checked={checked}
                            onChange={() => togglePreserveAdjustment(item.id)}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="font-medium text-[var(--foreground)]">
                              {item.lineLabel}
                            </span>
                          </span>
                          <span className="shrink-0 tabular-nums text-[var(--muted-foreground)]">
                            {formatFinancialMoney(item.amount)}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {preserveAdjustmentIds.size === 0
                    ? "Nenhum ajuste será mantido — todos os valores importados serão atualizados."
                    : `${preserveAdjustmentIds.size} de ${syncAdjustments.length} ajuste(s) serão mantidos.`}
                </p>
              </div>
            ) : null}

            <AlertDialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
              <AlertDialogCancel className="w-full sm:w-full">
                Cancelar
              </AlertDialogCancel>
              <AlertDialogAction
                className="w-full"
                onClick={() => confirmSyncOverwrite()}
              >
                Sincronizar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {activeModal === "reconcile" && data && reconcileTarget ? (
          <DreReconciliationModal
            open
            year={year}
            months={data.months}
            defaultMonth={reconcileTarget.month}
            reviewImportId={reconcileTarget.reviewImportId}
            onClose={() => {
              setActiveModal(null);
              setReconcileTarget(null);
            }}
            onChanged={handleReconciliationChanged}
            onError={setError}
          />
        ) : null}
      </div>
    </TooltipProvider>
  );
}
