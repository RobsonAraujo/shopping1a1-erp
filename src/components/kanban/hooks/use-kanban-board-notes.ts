"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import type { OperationCycleKind } from "@/generated/prisma/client";
import { readApiError } from "@/lib/api/api-client-error";
import type { KanbanBoardNoteView } from "@/lib/kanban/kanban-notes";

const TOAST_ERROR_OPTIONS = { duration: 8000 } as const;

/**
 * Notas avulsas de um quadro, compartilhadas pela organização. A lista inicial
 * vem do servidor junto com a página (sem "piscar" a contagem).
 *
 * - **Adicionar** espera o servidor (a nota precisa do id dele) e põe a nota
 *   no topo.
 * - **Apagar** é otimista; se falhar, a nota volta para o mesmo lugar. Se
 *   alguém já tinha apagado (404), fica apagada.
 */
export function useKanbanBoardNotes(
  kind: OperationCycleKind,
  initialNotes: KanbanBoardNoteView[],
) {
  const [notes, setNotes] = useState(initialNotes);
  const [adding, setAdding] = useState(false);

  /** Devolve `true` se a nota foi salva (quem chama limpa o rascunho). */
  const add = useCallback(
    async (text: string): Promise<boolean> => {
      setAdding(true);
      try {
        const res = await fetch("/api/kanban-notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind, text }),
        });
        if (!res.ok) {
          toast.error(await readApiError(res, "kanban_note_create_failed"), TOAST_ERROR_OPTIONS);
          return false;
        }
        const { note } = (await res.json()) as { note: KanbanBoardNoteView };
        setNotes((prev) => [note, ...prev]);
        return true;
      } catch {
        // `fetch` só rejeita sem resposta (rede caiu); erro HTTP volta acima.
        toast.error("Falha de rede ao salvar a nota.", TOAST_ERROR_OPTIONS);
        return false;
      } finally {
        setAdding(false);
      }
    },
    [kind],
  );

  const remove = useCallback(
    async (id: string) => {
      const index = notes.findIndex((note) => note.id === id);
      if (index < 0) return;
      const removed = notes[index];
      setNotes((prev) => prev.filter((note) => note.id !== id));

      const restore = () =>
        setNotes((prev) =>
          prev.some((note) => note.id === id)
            ? prev
            : [...prev.slice(0, index), removed, ...prev.slice(index)],
        );

      try {
        const res = await fetch(`/api/kanban-notes/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        if (res.ok || res.status === 404) return;
        restore();
        toast.error(await readApiError(res, "kanban_note_delete_failed"), TOAST_ERROR_OPTIONS);
      } catch {
        // `fetch` só rejeita sem resposta (rede caiu); erro HTTP volta acima.
        restore();
        toast.error("Falha de rede ao apagar a nota.", TOAST_ERROR_OPTIONS);
      }
    },
    [notes],
  );

  return { notes, adding, add, remove };
}
