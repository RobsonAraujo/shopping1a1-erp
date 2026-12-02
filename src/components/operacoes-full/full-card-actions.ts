import { PackagePlus, PowerOff } from "lucide-react";
import type { KanbanCardExtraAction } from "@/components/kanban/KanbanCardMenu";
import type { OperationsBoardCard } from "@/lib/compras/board/replenishment-cycle-data";

type FullCardActionHandlers = {
  onDeactivate: (card: OperationsBoardCard) => void;
  onRegister: () => void;
};

/**
 * Ações extras do menu ⋯ de um card do Kanban do Full. Desativar mexe no
 * cadastro em Produtos: sem cadastro não há o que desativar, então o card
 * oferece cadastrar em vez de mostrar um erro depois da confirmação.
 */
export function fullCardActions(
  card: OperationsBoardCard,
  { onDeactivate, onRegister }: FullCardActionHandlers,
): readonly KanbanCardExtraAction[] {
  if (!card.isRegistered) {
    return [
      {
        id: "register",
        label: "Cadastrar produto",
        icon: PackagePlus,
        onSelect: onRegister,
      },
    ];
  }
  return [
    {
      id: "deactivate",
      label: "Desativar produto",
      icon: PowerOff,
      destructive: true,
      onSelect: () => onDeactivate(card),
    },
  ];
}
