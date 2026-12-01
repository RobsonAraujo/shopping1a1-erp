import { z } from "zod";
import { kanbanNotesConfig } from "@/config/kanban";

/** Texto de uma nota do quadro: sem espaço nas pontas, nem vazia nem longa
 * demais. A mesma regra vale no servidor (rota) e no formulário. */
export const kanbanNoteTextSchema = z
  .string()
  .trim()
  .min(1, "Escreva a nota.")
  .max(
    kanbanNotesConfig.maxChars,
    `A nota pode ter até ${kanbanNotesConfig.maxChars} caracteres.`,
  );

/** O que a tela recebe de cada nota. */
export type KanbanBoardNoteView = { id: string; text: string };
