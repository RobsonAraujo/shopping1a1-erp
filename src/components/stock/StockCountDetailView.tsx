"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CirclePlay, Printer, Trash2 } from "lucide-react";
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
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { PlanningInfoTrigger } from "@/components/shared/PlanningInfoTrigger";
import { readApiError } from "@/lib/api/api-client-error";
import { countLineView } from "@/lib/stock/stock-count-view";
import { STOCK_COUNT_IN_TRANSIT } from "@/lib/stock/stock-labels";
import type { StockCountDetail } from "@/lib/stock/stock-counts";
import { StockCountApproveDialog } from "@/components/stock/StockCountApproveDialog";
import { StockCountLineRow, type CountLineDraft } from "@/components/stock/StockCountLineRow";
import { StockCountOpenNotice } from "@/components/stock/StockCountOpenNotice";
import { StockCountSummaryCards } from "@/components/stock/StockCountSummaryCards";
import { startTutorial } from "@/components/tutorials/tutorial-store";
import { formatDateTime, formatUnits } from "@/components/stock/stock-format";

type Draft = Record<string, CountLineDraft>;
type View = "all" | "pending" | "diff";
type ConfirmAction = "cancel" | "delete";

const EXPECTED_HINT =
  "Quanto você deve encontrar no galpão (Depósito Flex/Agência + não separado). Já soma os pedidos vendidos que ainda estão aí esperando a coleta: a venda baixa na hora, mas a mercadoria só sai quando o pedido é despachado. Exemplo: o sistema tem 20 e há 2 pedidos esperando a coleta, então o esperado é 22. O estoque do Full não entra nesta conta. Se o produto vender depois que o inventário foi aberto, a conta final sai na aprovação, pela hora em que você contou.";

const IN_TRANSIT_HELP = (
  <div className="space-y-1.5">
    <p>{STOCK_COUNT_IN_TRANSIT.what}</p>
    <p>{STOCK_COUNT_IN_TRANSIT.effect}</p>
    <p>
      <span className="font-semibold">Exemplo:</span> {STOCK_COUNT_IN_TRANSIT.example}
    </p>
    <p>{STOCK_COUNT_IN_TRANSIT.rule}</p>
  </div>
);

function parseCounted(raw: string): number | null {
  return raw.trim() === "" ? null : Math.max(0, Math.floor(Number(raw) || 0));
}

export function StockCountDetailView({ count, companyName }: { count: StockCountDetail; companyName: string }) {
  const router = useRouter();
  const editable = count.status === "counting";
  const [draft, setDraft] = useState<Draft>(() =>
    Object.fromEntries(
      count.lines.map((l) => [
        l.stockItemId,
        {
          counted: l.countedQty == null ? "" : String(l.countedQty),
          inTransit: l.inTransitQty == null ? "" : String(l.inTransitQty),
          note: l.note ?? "",
        },
      ]),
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
        const inTransitQty = parseCounted(draft[l.stockItemId].inTransit);
        const shown = countLineView({ ...l, status: count.status, countedQty: counted, inTransitQty });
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
            inTransitQty: parseCounted(draft[id].inTransit),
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

  function edit(id: string, patch: Partial<CountLineDraft>) {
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
        <div data-tour="count-notice">
          <StockCountOpenNotice
            counts={[{ id: count.id, referenceAt: count.referenceAt, supplierName: count.supplierName }]}
            showWhatToCount
            linkToCount={false}
          />
        </div>
      ) : null}
      <Card className="rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">Inventário de {formatDateTime(count.referenceAt)}</h2>
              <Badge variant={count.status === "approved" ? "success" : count.status === "cancelled" ? "muted" : "warning"}>
                {count.status === "approved" ? "Aprovado" : count.status === "cancelled" ? "Cancelado" : "Em contagem"}
              </Badge>
              <Button variant="ghost" size="sm" onClick={() => startTutorial("estoque-inventario")}>
                <CirclePlay aria-hidden />
                Ver o tour
              </Button>
            </div>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              {count.supplierName ?? "Todos os fornecedores"} · {formatUnits(count.lines.length)} produtos
              {count.blind ? " · contagem cega" : ""}
              {count.approvedAt ? ` · aprovado em ${formatDateTime(count.approvedAt)}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" data-tour="count-print" onClick={() => void printSheet()}>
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
                <Button variant="outline" data-tour="count-finish-later" onClick={() => void finishLater()} disabled={saving}>
                  Terminar depois
                </Button>
                <Button
                  data-tour="count-approve"
                  onClick={() => void openApprove()}
                  disabled={summary.counted === 0 || saving}
                >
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

      <div data-tour="count-filters" className="w-fit">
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
      </div>

      <Card className="overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="border-b border-[var(--border)] text-left text-xs text-[var(--muted-foreground)]">
              <tr>
                <th className="w-12 px-4 py-2.5 text-right font-medium">Nº</th>
                <th className="py-2.5 pr-3 font-medium">Produto</th>
                <th data-tour="count-col-expected" className="py-2.5 pr-3 text-right font-medium">
                  <span className="inline-flex items-center gap-0.5">
                    Esperado no galpão
                    <PlanningInfoTrigger content={EXPECTED_HINT} label="O que é Esperado no galpão" className="-my-1 h-6 w-6" />
                  </span>
                </th>
                <th className="w-28 py-2.5 pr-3 text-right font-medium">Contado</th>
                <th data-tour="count-col-transit" className="w-28 py-2.5 pr-3 text-right font-medium">
                  <span className="inline-flex items-center gap-0.5">
                    {STOCK_COUNT_IN_TRANSIT.label}
                    <PlanningInfoTrigger content={IN_TRANSIT_HELP} label="O que é A caminho do Full" className="-my-1 h-6 w-6" />
                  </span>
                </th>
                <th data-tour="count-col-diff" className="py-2.5 pr-3 text-right font-medium">Diferença</th>
                <th className="py-2.5 pr-3 font-medium">Observação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {visible.map((l, index) => (
                <StockCountLineRow
                  key={l.stockItemId}
                  line={l}
                  draft={draft[l.stockItemId]}
                  status={count.status}
                  editable={editable}
                  onEdit={(patch) => edit(l.stockItemId, patch)}
                  registerInput={(node) => {
                    if (node) inputs.current.set(l.stockItemId, node);
                    else inputs.current.delete(l.stockItemId);
                  }}
                  onEnter={() => focusNext(index)}
                />
              ))}
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-[var(--muted-foreground)]">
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
