"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormInput } from "@/components/ui/form-input";
import { formatMoneyBRL } from "@/lib/format-money";
import type { CountLineView } from "@/lib/stock/counts/stock-count-view";
import type { StockCountDetailLine } from "@/lib/stock/counts/stock-counts";
import { formatSignedUnits, formatTime, formatUnits } from "@/components/stock/stock-format";
import type { CountLineSaveState } from "@/components/stock/counts/use-stock-count-autosave";
import { cn } from "@/lib/utils";

/** O que está digitado numa linha (texto do input; em branco = não contado). */
export type CountLineDraft = { counted: string; inTransit: string; note: string };

export type CountLineShown = StockCountDetailLine &
  CountLineView & { counted: number | null; countedAt: string | null; value: number | null };

/** Embaixo do Contado: "salvando…" até a primeira hora chegar, depois a hora da contagem e o Recontar. */
function CountedAtSlot({
  line: l,
  saveState,
  editable,
  onRecount,
}: {
  line: CountLineShown;
  saveState: CountLineSaveState;
  editable: boolean;
  onRecount: () => void;
}) {
  const slot = "mt-0.5 flex items-center justify-end gap-1 text-[11px] text-[var(--muted-foreground)]";
  if (saveState === "failed") {
    return <span className={cn(slot, "text-[var(--destructive)]")}>não salvou</span>;
  }
  // Só na primeira contagem: corrigir o número mantém a hora, então ela continua à mostra.
  if (saveState === "saving" && l.counted != null && !l.countedAt) {
    return (
      <span className={slot}>
        <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden />
        salvando…
      </span>
    );
  }
  if (l.counted == null) return null;
  return (
    <span className={slot}>
      {l.countedAt ? <span>às {formatTime(l.countedAt)}</span> : null}
      {editable ? (
        <>
          {l.countedAt ? <span aria-hidden>·</span> : null}
          <Button
            variant="link"
            aria-label={`Recontar ${l.title}`}
            onClick={onRecount}
            className="h-auto p-0 text-[11px] font-normal sm:h-auto"
          >
            Recontar
          </Button>
        </>
      ) : null}
    </span>
  );
}

/** Uma linha da contagem: produto, esperado, contado (com a hora), a caminho do Full, diferença e observação. */
export function StockCountLineRow({
  line: l,
  draft,
  status,
  editable,
  saveState,
  onEdit,
  onSaveNow,
  onRecount,
  registerInput,
  onEnter,
}: {
  line: CountLineShown;
  draft: CountLineDraft;
  status: "counting" | "approved" | "cancelled";
  editable: boolean;
  saveState: CountLineSaveState;
  onEdit: (patch: Partial<CountLineDraft>) => void;
  /** Enter ou sair do Contado: salva sem esperar a pausa na digitação. */
  onSaveNow: () => void;
  onRecount: () => void;
  registerInput: (node: HTMLInputElement | null) => void;
  onEnter: () => void;
}) {
  return (
    <tr className={cn(Boolean(l.diff) && "bg-amber-500/[0.04]")}>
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
        {status === "approved" && l.expectedAtCountQty != null ? (
          <span className="block text-[11px] text-[var(--muted-foreground)]">na hora da contagem</span>
        ) : l.pendingShipmentQty > 0 ? (
          <span className="block text-[11px] text-[var(--muted-foreground)]">
            inclui {formatUnits(l.pendingShipmentQty)} vendido{l.pendingShipmentQty === 1 ? "" : "s"} esperando coleta
          </span>
        ) : null}
      </td>
      <td data-tour="count-input" className="py-2 pr-3">
        <FormInput
          ref={registerInput}
          type="number"
          min={0}
          inputMode="numeric"
          aria-label={`Contado de ${l.title}`}
          disabled={!editable}
          value={draft.counted}
          onChange={(e) => onEdit({ counted: e.target.value })}
          onBlur={onSaveNow}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onSaveNow();
              onEnter();
            }
          }}
          className="ml-auto w-24 space-y-0"
          inputClassName="h-9 text-right tabular-nums sm:h-9"
        />
        <CountedAtSlot line={l} saveState={saveState} editable={editable} onRecount={onRecount} />
      </td>
      <td className="py-2 pr-3">
        <FormInput
          type="number"
          min={0}
          inputMode="numeric"
          aria-label={`A caminho do Full de ${l.title}`}
          disabled={!editable}
          value={draft.inTransit}
          onChange={(e) => onEdit({ inTransit: e.target.value })}
          placeholder={editable ? "0" : ""}
          className="ml-auto w-20 space-y-0"
          inputClassName="h-9 text-right tabular-nums sm:h-9"
        />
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
          <span className="block text-[11px] font-normal text-[var(--muted-foreground)]">{formatMoneyBRL(l.value)}</span>
        ) : null}
      </td>
      <td className="py-2 pr-3">
        <FormInput
          aria-label={`Observação de ${l.title}`}
          disabled={!editable}
          value={draft.note}
          onChange={(e) => onEdit({ note: e.target.value })}
          placeholder={editable ? "—" : ""}
          className="space-y-0"
          inputClassName="h-9 sm:h-9"
        />
      </td>
    </tr>
  );
}
