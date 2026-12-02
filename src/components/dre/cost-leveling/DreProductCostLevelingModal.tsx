"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  ChevronsUpDown,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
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
import { FormInput } from "@/components/ui/form-input";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DreProductCostLevelingFields,
  type DreProductCostLevelingFormValues,
} from "@/components/dre/cost-leveling/DreProductCostLevelingFields";
import { periodLabel, PeriodDateRangeField } from "@/components/dre/cost-leveling/DateRangeField";
import { useApiResource } from "@/hooks/use-api-resource";
import { readApiError } from "@/lib/api/api-client-error";
import {
  enumerateMonthsOverlappingDateRange,
  type DreProductCostLevelingView,
} from "@/lib/dre/cost-leveling/dre-product-cost-leveling-shared";
import { formatFinancialMoney } from "@/lib/pricing/financial-margin";
import { isDreMonthSyncable } from "@/lib/mercadolibre/orders/revenue-periods";
import { cn } from "@/lib/utils";

type DreProductCostLevelingModalProps = {
  open: boolean;
  year: number;
  onClose: () => void;
  onError: (message: string | null) => void;
  /** Sincroniza meses do ano atual do DRE afetados pelo nivelamento. */
  onSyncAffectedMonths: (months: number[]) => void;
};

type DateRange = { startDate: string; endDate: string };

type FormState = DreProductCostLevelingFormValues & {
  sku: string;
  /** Identidade do produto selecionado — é ela que resolve o nivelamento no
   * servidor; `sku` é só o texto exibido. */
  productMlItemId: string | null;
  startDate: string;
  endDate: string;
};

function emptyForm(year: number): FormState {
  return {
    sku: "",
    productMlItemId: null,
    startDate: `${year}-01-01`,
    endDate: `${year}-03-31`,
    hasIcmsSt: false,
    unitCostNf: null,
    purchaseCostWithSt: null,
    ipiPercent: 0,
    purchaseIcmsPercent: null,
    extraCosts: null,
    isMonophasic: null,
    saleIcmsPercent: null,
    isImported: null,
    pmaPrice: null,
  };
}

function formFromItem(item: DreProductCostLevelingView): FormState {
  return {
    // SKU atual, não o texto congelado: o congelado pode não corresponder a
    // nenhum produto depois de um sync, e como o seletor abaixo filtra a
    // lista por este campo, usá-lo faria a lista saltar e o save falhar.
    sku: item.currentSku ?? item.sku,
    productMlItemId: item.productMlItemId ?? null,
    startDate: item.startDate,
    endDate: item.endDate,
    hasIcmsSt: item.hasIcmsSt,
    unitCostNf: item.unitCostNf,
    purchaseCostWithSt: item.purchaseCostWithSt,
    ipiPercent: item.ipiPercent,
    purchaseIcmsPercent: item.purchaseIcmsPercent,
    extraCosts: item.extraCosts,
    isMonophasic: item.isMonophasic,
    saleIcmsPercent: item.saleIcmsPercent,
    isImported: item.isImported,
    pmaPrice: item.pmaPrice,
  };
}

function SkuComboboxField({
  value,
  onValueChange,
  options,
  disabled,
  loading,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: string[];
  disabled?: boolean;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((sku) => sku.toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="space-y-1.5">
      <label className="block text-xs font-medium text-[var(--muted-foreground)]">
        SKU
      </label>
      <Button
        type="button"
        variant="outline"
        disabled={disabled || loading}
        role="combobox"
        aria-expanded={open}
        className="h-10 w-full justify-between font-normal"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (!next) setQuery("");
            return next;
          });
        }}
      >
        <span
          className={cn(
            "truncate",
            !value && "text-[var(--muted-foreground)]",
          )}
        >
          {loading
            ? "Carregando SKUs…"
            : value || "Selecione um SKU cadastrado…"}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden />
      </Button>

      {open ? (
        <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--popover)] text-[var(--popover-foreground)] shadow-sm">
          <div className="relative border-b border-[var(--border)] p-2">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]"
              aria-hidden
            />
            <FormInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pesquisar SKU…"
              inputClassName="h-9 pl-9"
              aria-label="Pesquisar SKU"
              autoComplete="off"
              autoFocus
            />
          </div>
          <ul className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-[var(--muted-foreground)]">
                {options.length === 0
                  ? "Nenhum SKU cadastrado em Meus produtos."
                  : `Nenhum SKU para “${query.trim()}”.`}
              </li>
            ) : (
              filtered.map((sku) => {
                const selected = sku === value;
                return (
                  <li key={sku}>
                    <button
                      type="button"
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--accent)]/40",
                        selected && "bg-[var(--accent)]/30",
                      )}
                      onClick={() => {
                        onValueChange(sku);
                        setOpen(false);
                        setQuery("");
                      }}
                    >
                      <Check
                        className={cn(
                          "size-3.5 shrink-0",
                          selected ? "opacity-100" : "opacity-0",
                        )}
                        aria-hidden
                      />
                      <span className="truncate">{sku}</span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function DreProductCostLevelingModal({
  open,
  year,
  onClose,
  onError,
  onSyncAffectedMonths,
}: DreProductCostLevelingModalProps) {
  const [items, setItems] = useState<DreProductCostLevelingView[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(() => emptyForm(year));
  const [pendingDelete, setPendingDelete] =
    useState<DreProductCostLevelingView | null>(null);
  /**
   * Faixas alteradas desde a última re-sincronização — acumulam (salvar dois
   * nivelamentos seguidos não pode esquecer o primeiro) e, na edição, incluem a
   * faixa antiga: os meses que saíram do período também mudam de custo.
   */
  const [pendingResyncRanges, setPendingResyncRanges] = useState<DateRange[]>(
    [],
  );
  /** Faixa original do nivelamento em edição. */
  const [editingRange, setEditingRange] = useState<DateRange | null>(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  type ProductSummary = {
    mlItemId: string;
    sku: string | null;
    unitCostNf: number;
    hasIcmsSt: boolean;
    purchaseCostWithSt: number | null;
    ipiPercent: number;
    purchaseIcmsPercent: number;
    extraCosts: number;
    isMonophasic: boolean;
    saleIcmsPercent: number;
    isImported: boolean;
    pmaPrice: number | null;
  };

  const productsResource = useApiResource<{
    products: ProductSummary[];
  }>("/api/products", { enabled: open, fallbackError: "products_load_failed" });
  const productSkus = useMemo(
    () =>
      (productsResource.data?.products ?? [])
        .map((p) => p.sku)
        .filter((sku): sku is string => Boolean(sku))
        .sort((a, b) => a.localeCompare(b, "pt-BR")),
    [productsResource.data],
  );
  const productBySku = useMemo(() => {
    const map = new Map<string, ProductSummary>();
    for (const product of productsResource.data?.products ?? []) {
      if (product.sku) map.set(product.sku, product);
    }
    return map;
  }, [productsResource.data]);

  function applySkuSelection(sku: string) {
    const product = productBySku.get(sku);
    setForm((f) => ({
      ...f,
      sku,
      productMlItemId: product?.mlItemId ?? null,
      ...(product
        ? {
            hasIcmsSt: product.hasIcmsSt,
            unitCostNf: product.unitCostNf,
            purchaseCostWithSt: product.purchaseCostWithSt,
            ipiPercent: product.ipiPercent,
            purchaseIcmsPercent: product.purchaseIcmsPercent,
            extraCosts: product.extraCosts,
            isMonophasic: product.isMonophasic,
            saleIcmsPercent: product.saleIcmsPercent,
            isImported: product.isImported,
            pmaPrice: product.pmaPrice,
          }
        : {}),
    }));
  }

  const loadItems = useCallback(
    async (mlItemId: string | null, sku: string) => {
      if (!mlItemId && !sku) {
        setItems([]);
        return;
      }
      setLoading(true);
      try {
        // Por identidade sempre que houver: o texto é ambíguo quando dois
        // anúncios do mesmo item carregam o mesmo SKU.
        const query = mlItemId
          ? `mlItemId=${encodeURIComponent(mlItemId)}`
          : `sku=${encodeURIComponent(sku)}`;
        const res = await fetch(`/api/dre/product-cost-leveling?${query}`);
        if (!res.ok) {
          onError(await readApiError(res, "dre_product_cost_leveling_failed"));
          return;
        }
        const json = (await res.json()) as {
          items?: DreProductCostLevelingView[];
        };
        setItems(json.items ?? []);
        onError(null);
      } catch {
        onError("Falha de rede ao carregar nivelamentos.");
      } finally {
        setLoading(false);
      }
    },
    [onError],
  );

  useEffect(() => {
    if (!open) return;
    setEditingId(null);
    setEditingRange(null);
    setForm(emptyForm(year));
    setPendingResyncRanges([]);
    setConfirmCloseOpen(false);
    setItems([]);
  }, [open, year]);

  useEffect(() => {
    if (!open) return;
    void loadItems(form.productMlItemId, form.sku);
  }, [open, form.productMlItemId, form.sku, loadItems]);

  // Mantém o SKU selecionado (só reseta os outros campos) — é o mesmo
  // seletor que também filtra "Nivelamentos cadastrados" abaixo, então
  // depois de salvar dá pra continuar cadastrando outro período do mesmo SKU.
  function resetForm() {
    setEditingId(null);
    setEditingRange(null);
    setForm((f) => ({
      ...emptyForm(year),
      sku: f.sku,
      productMlItemId: f.productMlItemId,
    }));
  }

  async function save() {
    const sku = form.sku.trim();
    if (!sku) {
      onError("Informe o SKU.");
      return;
    }
    if (form.hasIcmsSt) {
      if (form.purchaseCostWithSt === null) {
        onError("Informe o custo de compra somado ICMS-ST.");
        return;
      }
    } else if (form.unitCostNf === null) {
      onError("Informe o custo unitário NF.");
      return;
    }

    const body = {
      sku,
      productMlItemId: form.productMlItemId ?? undefined,
      startDate: form.startDate,
      endDate: form.endDate,
      hasIcmsSt: form.hasIcmsSt,
      unitCostNf: form.unitCostNf ?? 0,
      purchaseCostWithSt: form.hasIcmsSt ? form.purchaseCostWithSt : null,
      ipiPercent: form.ipiPercent ?? 0,
      purchaseIcmsPercent: form.purchaseIcmsPercent,
      extraCosts: form.extraCosts,
      isMonophasic: form.isMonophasic,
      saleIcmsPercent: form.saleIcmsPercent,
      isImported: form.isImported,
      pmaPrice: form.pmaPrice,
    };

    setBusy(true);
    try {
      const res = await fetch(
        editingId
          ? `/api/dre/product-cost-leveling/${editingId}`
          : "/api/dre/product-cost-leveling",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!res.ok) {
        onError(await readApiError(res, "dre_product_cost_leveling_save_failed"));
        return;
      }
      onError(null);
      const changed: DateRange[] = [
        { startDate: body.startDate, endDate: body.endDate },
      ];
      if (editingId && editingRange) changed.push(editingRange);
      setPendingResyncRanges((prev) => [...prev, ...changed]);
      resetForm();
      await loadItems(form.productMlItemId, sku);
      toast.success("Nivelamento de custo salvo.");
    } catch {
      onError("Falha de rede ao salvar nivelamento.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/dre/product-cost-leveling/${pendingDelete.id}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        onError(await readApiError(res, "dre_product_cost_leveling_delete_failed"));
        return;
      }
      onError(null);
      setPendingResyncRanges((prev) => [
        ...prev,
        { startDate: pendingDelete.startDate, endDate: pendingDelete.endDate },
      ]);
      if (editingId === pendingDelete.id) resetForm();
      setPendingDelete(null);
      await loadItems(form.productMlItemId, form.sku);
      toast.success("Nivelamento de custo removido.");
    } catch {
      onError("Falha de rede ao excluir nivelamento.");
    } finally {
      setBusy(false);
    }
  }

  const pendingMonths = useMemo(
    () =>
      pendingResyncRanges.flatMap((range) =>
        enumerateMonthsOverlappingDateRange(range.startDate, range.endDate),
      ),
    [pendingResyncRanges],
  );
  const affectedMonths = useMemo(
    () =>
      [
        ...new Set(
          pendingMonths
            .filter(
              (m) => m.year === year && isDreMonthSyncable(m.year, m.month),
            )
            .map((m) => m.month),
        ),
      ].sort((a, b) => a - b),
    [pendingMonths, year],
  );
  const hasOtherYearMonths = pendingMonths.some((m) => m.year !== year);

  function syncAffected() {
    if (affectedMonths.length > 0) {
      onSyncAffectedMonths(affectedMonths);
    }
    setPendingResyncRanges([]);
    setConfirmCloseOpen(false);
    onClose();
  }

  /** Fechar com nivelamento não aplicado pergunta antes — senão o DRE fica com custo antigo sem ninguém perceber. */
  function requestClose() {
    if (busy) return;
    if (affectedMonths.length > 0) {
      setConfirmCloseOpen(true);
      return;
    }
    onClose();
  }

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
      >
        <SheetContent className="flex h-[92vh] flex-col sm:max-h-[92vh] sm:w-[95vw] sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle>Nivelar custos de produto</SheetTitle>
            <SheetDescription>
              Cadastre um custo unitário por SKU e intervalo de datas só para o
              DRE. Pedidos nesse período usam o custo nivelado; fora dele, o
              cadastro de Meus produtos. Depois de salvar, re-sincronize os
              meses afetados.
            </SheetDescription>
          </SheetHeader>

          <SheetBody className="flex flex-1 flex-col gap-4 overflow-y-auto">
            {pendingResyncRanges.length > 0 ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                <p className="font-medium">
                  Nivelamento salvo. Re-sincronize para aplicar no DRE.
                </p>
                <p className="mt-1">
                  {pendingResyncRanges.length === 1 ? "Período: " : "Períodos: "}
                  {pendingResyncRanges
                    .map((range) => periodLabel(range.startDate, range.endDate))
                    .join("; ")}
                  .
                  {hasOtherYearMonths
                    ? ` Há meses em outros anos — troque o ano do DRE e sincronize também.`
                    : null}
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="mt-2 h-8 gap-1 text-xs"
                  disabled={affectedMonths.length === 0}
                  onClick={syncAffected}
                >
                  <RefreshCw className="size-3.5" aria-hidden />
                  Sincronizar meses afetados ({year})
                </Button>
              </div>
            ) : null}

            <div className="space-y-3 rounded-xl border border-[var(--border)] p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                {editingId ? "Editar nivelamento" : "Novo nivelamento"}
              </p>
              <SkuComboboxField
                value={form.sku}
                onValueChange={applySkuSelection}
                options={productSkus}
                disabled={busy}
                loading={productsResource.loading && productSkus.length === 0}
              />
              <PeriodDateRangeField
                startDate={form.startDate}
                endDate={form.endDate}
                disabled={busy}
                onChange={(startDate, endDate) =>
                  setForm((f) => ({ ...f, startDate, endDate }))
                }
              />

              <DreProductCostLevelingFields
                form={form}
                onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
                busy={busy}
              />

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="h-8 gap-1 text-xs"
                  disabled={busy}
                  onClick={() => void save()}
                >
                  <Plus className="size-3.5" aria-hidden />
                  {editingId ? "Salvar alterações" : "Cadastrar"}
                </Button>
                {editingId ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs"
                    disabled={busy}
                    onClick={resetForm}
                  >
                    Cancelar edição
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Nivelamentos cadastrados
              </p>
              {!form.sku ? (
                <p className="text-sm text-[var(--muted-foreground)]">
                  Selecione um SKU acima para ver os nivelamentos cadastrados.
                </p>
              ) : loading ? (
                <p className="text-sm text-[var(--muted-foreground)]">
                  Carregando…
                </p>
              ) : items.length === 0 ? (
                <p className="text-sm text-[var(--muted-foreground)]">
                  Nenhum nivelamento para este SKU ainda.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {item.currentSku ?? item.sku}
                        </p>
                        {item.currentSku && item.currentSku !== item.sku ? (
                          <p className="truncate text-xs text-[var(--muted-foreground)]">
                            cadastrado como &quot;{item.sku}&quot;
                          </p>
                        ) : null}
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {periodLabel(item.startDate, item.endDate)} ·{" "}
                          {formatFinancialMoney(item.pricingCost)}
                          {item.hasIcmsSt ? " (com ST)" : " (NF)"}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Editar ${item.sku}`}
                          disabled={busy}
                          onClick={() => {
                            setEditingId(item.id);
                            setEditingRange({
                              startDate: item.startDate,
                              endDate: item.endDate,
                            });
                            setForm(formFromItem(item));
                          }}
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Excluir ${item.sku}`}
                          disabled={busy}
                          onClick={() => setPendingDelete(item)}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </SheetBody>

          <SheetFooter>
            <Button type="button" variant="outline" onClick={requestClose}>
              Fechar
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmCloseOpen} onOpenChange={setConfirmCloseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sincronizar meses afetados agora?</AlertDialogTitle>
            <AlertDialogDescription>
              {`O nivelamento só entra no DRE depois de re-sincronizar ${
                affectedMonths.length === 1
                  ? "1 mês"
                  : `${affectedMonths.length} meses`
              } de ${year}. As conciliações desses meses são mantidas. Se deixar para depois, sincronize esses meses manualmente (nivelamento criado ou editado fica sinalizado no mês até a sincronização; exclusão não).`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setPendingResyncRanges([]);
                onClose();
              }}
            >
              Depois
            </AlertDialogCancel>
            <AlertDialogAction onClick={syncAffected}>
              Sincronizar agora
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir nivelamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete
                ? `Remover o nivelamento de ${pendingDelete.currentSku ?? pendingDelete.sku} (${periodLabel(
                    pendingDelete.startDate,
                    pendingDelete.endDate,
                  )})? O DRE voltará a usar o cadastro de Meus produtos após re-sincronizar.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
