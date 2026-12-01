"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormInput } from "@/components/ui/form-input";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { PlanningInfoTrigger } from "@/components/shared/PlanningInfoTrigger";
import { readApiError } from "@/lib/api/api-client-error";
import { formatMoneyBRL } from "@/lib/format-money";
import { countLineView } from "@/lib/stock/stock-count-view";
import type { StockCountDetail } from "@/lib/stock/stock-counts";
import { StockCountApproveDialog } from "@/components/stock/StockCountApproveDialog";
import { StockCountOpenNotice } from "@/components/stock/StockCountOpenNotice";
import { StockCountSummaryCards } from "@/components/stock/StockCountSummaryCards";
import { formatDateTime, formatSignedUnits, formatTime, formatUnits } from "@/components/stock/stock-format";
import { cn } from "@/lib/utils";

type Draft = Record<string, { counted: string; note: string }>;
type View = "all" | "pending" | "diff";
type ConfirmAction = "cancel" | "delete";

const EXPECTED_HINT =
  "Quanto você deve encontrar no galpão (Depósito Flex/Agência + não separado). Já soma os pedidos vendidos que ainda estão aí esperando a coleta: a venda baixa na hora, mas a mercadoria só sai quando o pedido é despachado. Exemplo: o sistema tem 20 e há 2 pedidos esperando a coleta, então o esperado é 22. O estoque do Full não entra nesta conta. Se o produto vender depois que o inventário foi aberto, a conta final sai na aprovação, pela hora em que você contou.";

function parseCounted(raw: string): number | null {
  return raw.trim() === "" ? null : Math.max(0, Math.floor(Number(raw) || 0));
}

export function StockCountDetailView({ count, companyName }: { count: StockCountDetail; companyName: string }) {
  const router = useRouter();
  const editable = count.status === "counting";
  const [draft, setDraft] = useState<Draft>(() =>
    Object.fromEntries(
      count.lines.map((l) => [l.stockItemId, { counted: l.countedQty == null ? "" : String(l.countedQty), note: l.note ?? "" }]),
    ),
  );
  // Hora da contagem de cada linha: vem do servidor e é atualizada a cada salvamento.
  const [countedAt, setCountedAt] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(count.lines.map((l) => [l.stockItemId, l.countedAt])),
  );
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<View>("all");
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputs = useRef(new Map<string, HTMLInputElement>());

  const lines = useMemo(
    () =>
      count.lines.map((l) => {
        const counted = parseCounted(draft[l.stockItemId].counted);
        const shown = countLineView({ ...l, status: count.status, countedQty: counted });
        return {
          ...l,
          ...shown,
          counted,
          countedAt: countedAt[l.stockItemId] ?? null,
          value: shown.diff == null || l.unitCost == null ? null : shown.diff * l.unitCost,
        };
      }),
    [count.lines, count.status, draft, countedAt],
  );

  const summary = useMemo(() => {
    let counted = 0;
    let divergences = 0;
    let value = 0;
    let missing = 0;
    let surplus = 0;
    let settling = 0;
    for (const l of lines) {
      if (l.counted == null) continue;
      counted += 1;
      if (l.settlesAtApproval) settling += 1;
      if (l.diff) {
        divergences += 1;
        value += l.value ?? 0;
        if (l.diff < 0) missing += -l.diff;
        else surplus += l.diff;
      }
    }
    return { counted, divergences, value, missing, surplus, settling };
  }, [lines]);

  const visible = lines.filter((l) =>
    view === "pending" ? l.counted == null : view === "diff" ? Boolean(l.diff) || l.settlesAtApproval : true,
  );

  // Salva sozinho 1,2 s depois da última digitação.
  useEffect(() => {
    if (!editable || dirty.size === 0) return;
    const id = window.setTimeout(() => void save(), 1200);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, draft, editable]);

  async function save(): Promise<boolean> {
    if (dirty.size === 0) return true;
    const ids = [...dirty];
    setSaving(true);
    try {
      const res = await fetch(`/api/stock/counts/${count.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: ids.map((id) => ({
            stockItemId: id,
            countedQty: parseCounted(draft[id].counted),
            note: draft[id].note.trim() || null,
          })),
        }),
      });
      if (!res.ok) {
        toast.error(await readApiError(res, "stock_action_failed"));
        return false;
      }
      const json = (await res.json()) as { countedAt?: Record<string, string | null> };
      if (json.countedAt) setCountedAt((prev) => ({ ...prev, ...json.countedAt }));
      setDirty((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
      return true;
    } finally {
      setSaving(false);
    }
  }

  function edit(id: string, patch: Partial<{ counted: string; note: string }>) {
    setDraft((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    setDirty((prev) => new Set(prev).add(id));
  }

  function focusNext(index: number) {
    const next = visible[index + 1];
    if (next) inputs.current.get(next.stockItemId)?.focus();
  }

  async function openApprove() {
    if (await save()) setApproveOpen(true);
  }

  /** Sai da contagem sem aprovar: salva o que falta e o inventário fica em andamento. */
  async function finishLater() {
    if (!(await save())) return;
    toast.success("Contagem salva. O inventário fica em andamento até você aprovar.");
    router.push("/dashboard/inventory/inventario");
  }

  async function finish(action: ConfirmAction) {
    setBusy(true);
    try {
      const res =
        action === "delete"
          ? await fetch(`/api/stock/counts/${count.id}`, { method: "DELETE" })
          : await fetch(`/api/stock/counts/${count.id}/cancel`, { method: "POST" });
      if (!res.ok) {
        toast.error(await readApiError(res, "stock_action_failed"));
        return;
      }
      setConfirm(null);
      if (action === "delete") {
        toast.success("Inventário excluído.");
        router.push("/dashboard/inventory/inventario");
        return;
      }
      toast.success("Inventário cancelado.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function printSheet() {
    const { downloadStockCountPdf } = await import("@/lib/stock/stock-count-pdf");
    downloadStockCountPdf(count, companyName);
  }

  return (
    <div className="space-y-4">
      {editable ? (
        <StockCountOpenNotice
          counts={[{ id: count.id, referenceAt: count.referenceAt, supplierName: count.supplierName }]}
          showWhatToCount
          linkToCount={false}
        />
      ) : null}
      <Card className="rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">Inventário de {formatDateTime(count.referenceAt)}</h2>
              <Badge variant={count.status === "approved" ? "success" : count.status === "cancelled" ? "muted" : "warning"}>
                {count.status === "approved" ? "Aprovado" : count.status === "cancelled" ? "Cancelado" : "Em contagem"}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              {count.supplierName ?? "Todos os fornecedores"} · {formatUnits(count.lines.length)} produtos
              {count.blind ? " · contagem cega" : ""}
              {count.approvedAt ? ` · aprovado em ${formatDateTime(count.approvedAt)}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void printSheet()}>
              <Printer aria-hidden />
              Imprimir folha
            </Button>
            {count.status !== "approved" ? (
              <Button
                variant="ghost"
                className="text-[var(--destructive)] hover:text-[var(--destructive)]"
                onClick={() => setConfirm("delete")}
              >
                <Trash2 aria-hidden />
                Excluir
              </Button>
            ) : null}
            {editable ? (
              <>
                <Button variant="ghost" onClick={() => setConfirm("cancel")}>
                  Cancelar inventário
                </Button>
                <Button variant="outline" onClick={() => void finishLater()} disabled={saving}>
                  Terminar depois
                </Button>
                <Button onClick={() => void openApprove()} disabled={summary.counted === 0 || saving}>
                  <CheckCircle2 aria-hidden />
                  Aprovar ajustes
                </Button>
              </>
            ) : null}
          </div>
        </div>
        <StockCountSummaryCards summary={summary} total={count.lines.length} />
        {editable ? (
          <p className="mt-3 text-xs text-[var(--muted-foreground)]">
            {saving ? "Salvando…" : dirty.size > 0 ? "Alterações não salvas…" : "Tudo salvo."} A contagem salva sozinha:
            pode sair e voltar depois. Deixe em branco o que não foi contado: em branco é diferente de 0. Enter pula para o
            próximo produto. Para recontar, apague e digite de novo: a hora da contagem muda.
          </p>
        ) : null}
      </Card>

      <SegmentedTabs
        tabs={[
          { id: "all", label: "Todos" },
          { id: "pending", label: "Não contados" },
          { id: "diff", label: "Com diferença" },
        ]}
        value={view}
        onValueChange={setView}
        baseId="count-view"
        ariaLabel="Filtrar linhas"
      />

      <Card className="overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-[var(--border)] text-left text-xs text-[var(--muted-foreground)]">
              <tr>
                <th className="w-12 px-4 py-2.5 text-right font-medium">Nº</th>
                <th className="py-2.5 pr-3 font-medium">Produto</th>
                <th className="py-2.5 pr-3 text-right font-medium">
                  <span className="inline-flex items-center gap-0.5">
                    Esperado no galpão
                    <PlanningInfoTrigger content={EXPECTED_HINT} label="O que é Esperado no galpão" className="-my-1 h-6 w-6" />
                  </span>
                </th>
                <th className="w-28 py-2.5 pr-3 text-right font-medium">Contado</th>
                <th className="py-2.5 pr-3 text-right font-medium">Diferença</th>
                <th className="py-2.5 pr-3 font-medium">Observação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {visible.map((l, index) => (
                <tr key={l.stockItemId} className={cn(Boolean(l.diff) && "bg-amber-500/[0.04]")}>
                  <td className="px-4 py-2 text-right tabular-nums text-[var(--muted-foreground)]">{l.position}</td>
                  <td className="py-2 pr-3">
                    <span className="line-clamp-1 font-medium">{l.title}</span>
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {l.sku ?? "Sem SKU"} · {l.supplierName}
                      {editable && l.changedSinceOpening
                        ? l.salesSinceOpening > 0
                          ? ` · ${formatUnits(l.salesSinceOpening)} vendida${l.salesSinceOpening === 1 ? "" : "s"} desde a abertura`
                          : " · lançamento desde a abertura"
                        : ""}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {formatUnits(l.expected)}
                    {count.status === "approved" && l.expectedAtCountQty != null ? (
                      <span className="block text-[11px] text-[var(--muted-foreground)]">na hora da contagem</span>
                    ) : l.pendingShipmentQty > 0 ? (
                      <span className="block text-[11px] text-[var(--muted-foreground)]">
                        inclui {formatUnits(l.pendingShipmentQty)} vendido{l.pendingShipmentQty === 1 ? "" : "s"} esperando
                        coleta
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">
                    <FormInput
                      ref={(node) => {
                        if (node) inputs.current.set(l.stockItemId, node);
                        else inputs.current.delete(l.stockItemId);
                      }}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      aria-label={`Contado de ${l.title}`}
                      disabled={!editable}
                      value={draft[l.stockItemId].counted}
                      onChange={(e) => edit(l.stockItemId, { counted: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          focusNext(index);
                        }
                      }}
                      className="ml-auto w-24 space-y-0"
                      inputClassName="h-9 text-right tabular-nums sm:h-9"
                    />
                    {l.counted != null && l.countedAt ? (
                      <span className="mt-0.5 block text-right text-[11px] text-[var(--muted-foreground)]">
                        às {formatTime(l.countedAt)}
                      </span>
                    ) : null}
                  </td>
                  <td
                    className={cn(
                      "py-2 pr-3 text-right font-semibold tabular-nums",
                      l.diff != null && l.diff < 0 && "text-[var(--destructive)]",
                      l.diff != null && l.diff > 0 && "text-emerald-700 dark:text-emerald-400",
                    )}
                  >
                    {l.settlesAtApproval ? (
                      <span className="text-xs font-normal text-[var(--muted-foreground)]">na aprovação</span>
                    ) : l.diff == null ? (
                      "—"
                    ) : (
                      formatSignedUnits(l.diff)
                    )}
                    {l.value != null && l.diff !== 0 ? (
                      <span className="block text-[11px] font-normal text-[var(--muted-foreground)]">
                        {formatMoneyBRL(l.value)}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">
                    <FormInput
                      aria-label={`Observação de ${l.title}`}
                      disabled={!editable}
                      value={draft[l.stockItemId].note}
                      onChange={(e) => edit(l.stockItemId, { note: e.target.value })}
                      placeholder={editable ? "—" : ""}
                      className="space-y-0"
                      inputClassName="h-9 sm:h-9"
                    />
                  </td>
                </tr>
              ))}
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[var(--muted-foreground)]">
                    Nada neste filtro.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      {approveOpen ? <StockCountApproveDialog countId={count.id} onClose={() => setApproveOpen(false)} /> : null}

      <AlertDialog open={confirm != null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "delete" ? "Excluir este inventário?" : "Cancelar este inventário?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "Ele some da lista com tudo que foi digitado. Nada muda no estoque."
                : "Nada muda no estoque. O que já foi digitado fica guardado, mas o inventário não pode mais ser aprovado."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              variant={confirm === "delete" ? "destructive" : "default"}
              onClick={(e) => {
                // Fica aberto até a resposta: o texto mostra o andamento.
                e.preventDefault();
                if (confirm) void finish(confirm);
              }}
            >
              {confirm === "delete"
                ? busy
                  ? "Excluindo…"
                  : "Excluir"
                : busy
                  ? "Cancelando…"
                  : "Cancelar inventário"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
