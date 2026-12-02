"use client";

import { useState } from "react";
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
import { FormSelect, type SelectOption } from "@/components/ui/form-select";
import { UserFeedback } from "@/components/ui/user-feedback";
import type { DeleteColumnResult, KanbanColumnRow } from "@/components/kanban/hooks/use-kanban-columns";

type KanbanDeleteColumnDialogProps = {
  column: KanbanColumnRow;
  /** Cards que o board desenha nesta coluna. */
  visibleCardCount: number;
  otherColumns: SelectOption[];
  onDelete: (id: string, moveCardsToColumnId?: string) => Promise<DeleteColumnResult>;
  onClose: () => void;
};

function cardsLabel(count: number): string {
  return `${count} card${count === 1 ? "" : "s"}`;
}

function describeCards(cardCount: number, visibleCardCount: number): string {
  if (cardCount === 0) return "Essa coluna está vazia — pode excluir sem afetar nenhum card.";
  const choose = "Escolha para qual coluna movê-los antes de excluir.";
  const hidden = cardCount - visibleCardCount;
  if (hidden <= 0) return `Essa coluna tem ${cardsLabel(cardCount)}. ${choose}`;
  const where = "por exemplo, agrupados no card de um fornecedor";
  if (visibleCardCount === 0) {
    return `Essa coluna tem ${cardsLabel(cardCount)} que não ${cardCount === 1 ? "aparece" : "aparecem"} no quadro (${where}). ${choose}`;
  }
  return `Essa coluna tem ${cardsLabel(cardCount)}, e ${hidden} não ${hidden === 1 ? "aparece" : "aparecem"} no quadro (${where}). ${choose}`;
}

/**
 * Confirmação de excluir coluna. Quem decide se a coluna tem cards é o
 * servidor: o board pode desenhar menos cards do que a coluna tem (card de
 * fornecedor no Compras, kit, anúncio que o ML não devolveu). Quando o
 * servidor recusa com `needs_destination`, a janela passa a pedir o destino
 * com a contagem dele, em vez de mostrar um erro sem saída.
 */
export function KanbanDeleteColumnDialog({
  column,
  visibleCardCount,
  otherColumns,
  onDelete,
  onClose,
}: KanbanDeleteColumnDialogProps) {
  const [serverCardCount, setServerCardCount] = useState<number | null>(null);
  const [target, setTarget] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const cardCount = serverCardCount ?? visibleCardCount;
  const needsTarget = cardCount > 0;

  async function confirm() {
    if (needsTarget && !target) return;
    setDeleting(true);
    setError(null);
    const result = await onDelete(column.id, needsTarget ? target : undefined);
    setDeleting(false);
    if (result.ok) {
      onClose();
      return;
    }
    if (result.code === "needs_destination") {
      setServerCardCount(result.cardCount ?? Math.max(cardCount, 1));
      return;
    }
    setError(result.error);
  }

  return (
    <AlertDialog open onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir coluna &quot;{column.label}&quot;?</AlertDialogTitle>
          <AlertDialogDescription>{describeCards(cardCount, visibleCardCount)}</AlertDialogDescription>
        </AlertDialogHeader>
        {needsTarget ? (
          <FormSelect
            label="Mover cards para"
            value={target}
            onValueChange={setTarget}
            options={otherColumns}
            placeholder="Selecione a coluna de destino"
          />
        ) : null}
        {error ? <UserFeedback>{error}</UserFeedback> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={deleting || (needsTarget && !target)}
            onClick={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            Excluir
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
