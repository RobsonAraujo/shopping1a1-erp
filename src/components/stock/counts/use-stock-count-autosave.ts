"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { NETWORK_USER_ERROR, readApiError } from "@/lib/api/api-client-error";
import type { StockCountDetail } from "@/lib/stock/counts/stock-counts";
import type { CountLineDraft } from "@/components/stock/counts/StockCountLineRow";

/** Pausa na digitação antes de salvar sozinho. Enter e sair do Contado salvam na hora. */
const AUTOSAVE_DELAY_MS = 1200;

type Draft = Record<string, CountLineDraft>;
type CountedAtById = Record<string, string | null>;
type CountLineInput = {
  stockItemId: string;
  countedQty: number | null;
  inTransitQty: number | null;
  note: string | null;
};

/** Como está a gravação de uma linha: salva, esperando a vez ou enviando, ou falhou. */
export type CountLineSaveState = "saved" | "saving" | "failed";

/** Texto do campo → quantidade. Em branco é "não contado" (`null`), diferente de 0. */
export function parseCounted(raw: string): number | null {
  return raw.trim() === "" ? null : Math.max(0, Math.floor(Number(raw) || 0));
}

function initialDraft(lines: StockCountDetail["lines"]): Draft {
  return Object.fromEntries(
    lines.map((l) => [
      l.stockItemId,
      {
        counted: l.countedQty == null ? "" : String(l.countedQty),
        inTransit: l.inTransitQty == null ? "" : String(l.inTransitQty),
        note: l.note ?? "",
      },
    ]),
  );
}

function toLineInput(stockItemId: string, d: CountLineDraft): CountLineInput {
  return {
    stockItemId,
    countedQty: parseCounted(d.counted),
    inTransitQty: parseCounted(d.inTransit),
    note: d.note.trim() || null,
  };
}

/** Grava as linhas e devolve a hora da contagem de cada uma; `null` se falhou (o erro já virou aviso). */
async function patchCountLines(countId: string, lines: CountLineInput[]): Promise<CountedAtById | null> {
  try {
    const res = await fetch(`/api/stock/counts/${countId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines }),
    });
    if (!res.ok) {
      toast.error(await readApiError(res, "stock_action_failed"));
      return null;
    }
    const json = (await res.json()) as { countedAt?: CountedAtById };
    return json.countedAt ?? {};
  } catch {
    // `fetch` só lança sem conexão: o aviso diz isso, e a linha continua pendente.
    toast.error(NETWORK_USER_ERROR);
    return null;
  }
}

/**
 * O que está digitado na contagem e a gravação disso.
 *
 * - Salva sozinha depois de uma pausa na digitação; Enter e sair do Contado
 *   salvam na hora, para a hora da contagem aparecer logo e ficar perto da real.
 * - Uma gravação por vez: o "em branco" do Recontar chega ao servidor antes do
 *   número novo, e uma linha editada durante a gravação continua pendente (o
 *   valor novo vai na próxima, em vez de se perder).
 * - Gravação que falhou não tenta de novo sozinha a cada pausa: volta na
 *   próxima digitação, no Enter, ou ao aprovar ou terminar depois.
 */
export function useStockCountAutosave(count: StockCountDetail) {
  const editable = count.status === "counting";
  const [draft, setDraft] = useState<Draft>(() => initialDraft(count.lines));
  const [countedAt, setCountedAt] = useState<CountedAtById>(() =>
    Object.fromEntries(count.lines.map((l) => [l.stockItemId, l.countedAt])),
  );
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [flushRequested, setFlushRequested] = useState(false);

  // A gravação lê daqui: o estado da tela pode estar uma renderização atrás.
  const draftRef = useRef(draft);
  /** Linha com alteração não salva → número da última alteração dela. */
  const pendingRef = useRef(new Map<string, number>());
  const editSeq = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const enqueue = useCallback(<T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.current.then(task);
    // A fila segue mesmo se uma gravação lançar; quem pediu recebe o erro em `run`.
    queue.current = run.catch(() => undefined);
    return run;
  }, []);

  const syncPending = useCallback(() => setPendingIds(new Set(pendingRef.current.keys())), []);

  const save = useCallback(
    (): Promise<boolean> =>
      enqueue(async () => {
        const batch = [...pendingRef.current];
        if (batch.length === 0) return true;
        setFlushRequested(false);
        setSaving(true);
        try {
          const result = await patchCountLines(
            count.id,
            batch.map(([id]) => toLineInput(id, draftRef.current[id])),
          );
          if (!result) {
            setFailed(true);
            return false;
          }
          setFailed(false);
          setCountedAt((prev) => ({ ...prev, ...result }));
          for (const [id, seq] of batch) {
            if (pendingRef.current.get(id) === seq) pendingRef.current.delete(id);
          }
          return true;
        } finally {
          syncPending();
          setSaving(false);
        }
      }),
    [count.id, enqueue, syncPending],
  );

  const edit = useCallback(
    (id: string, patch: Partial<CountLineDraft>) => {
      const next = { ...draftRef.current, [id]: { ...draftRef.current[id], ...patch } };
      draftRef.current = next;
      editSeq.current += 1;
      pendingRef.current.set(id, editSeq.current);
      setDraft(next);
      setFailed(false);
      syncPending();
    },
    [syncPending],
  );

  /** Enter ou sair do Contado: salva sem esperar a pausa na digitação. */
  const saveNow = useCallback(() => {
    if (pendingRef.current.size === 0) return;
    setFailed(false);
    setFlushRequested(true);
  }, []);

  /**
   * Recontar: apaga a contagem e a hora da linha no servidor, na hora. A
   * próxima digitação marca a hora nova. Só limpa o campo depois que o
   * servidor confirmou: se falhar, a contagem antiga continua valendo.
   */
  const recount = useCallback(
    (id: string): Promise<boolean> =>
      enqueue(async () => {
        const seq = pendingRef.current.get(id);
        setSaving(true);
        try {
          const result = await patchCountLines(count.id, [
            toLineInput(id, { ...draftRef.current[id], counted: "" }),
          ]);
          if (!result) return false;
          const next = { ...draftRef.current, [id]: { ...draftRef.current[id], counted: "" } };
          draftRef.current = next;
          setDraft(next);
          setCountedAt((prev) => ({ ...prev, ...result }));
          if (pendingRef.current.get(id) === seq) pendingRef.current.delete(id);
          return true;
        } finally {
          syncPending();
          setSaving(false);
        }
      }),
    [count.id, enqueue, syncPending],
  );

  // Cada alteração reinicia a espera; com uma gravação em andamento, espera ela acabar.
  useEffect(() => {
    if (!editable || saving || failed || pendingIds.size === 0) return;
    const timer = window.setTimeout(() => void save(), flushRequested ? 0 : AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [editable, saving, failed, pendingIds, flushRequested, save]);

  function lineSaveState(id: string): CountLineSaveState {
    if (!pendingIds.has(id)) return "saved";
    return failed ? "failed" : "saving";
  }

  return {
    draft,
    countedAt,
    saving,
    failed,
    hasPending: pendingIds.size > 0,
    lineSaveState,
    edit,
    saveNow,
    save,
    recount,
  };
}
