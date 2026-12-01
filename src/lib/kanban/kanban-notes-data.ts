import type { OperationCycleKind } from "@/generated/prisma/client";
import { kanbanNotesConfig } from "@/config/kanban";
import { prisma } from "@/lib/db/db";
import { logServerError } from "@/lib/infra/server-public-error";
import type { KanbanBoardNoteView } from "@/lib/kanban/kanban-notes";

const NOTE_SELECT = { id: true, text: true } as const;

/** O pedaço do Prisma que as notas usam — recebido por parâmetro para o
 * teste trocar por um falso sem banco. */
export type KanbanNotesDb = {
  kanbanBoardNote: {
    findMany(args: {
      where: { organizationId: string; kind: OperationCycleKind };
      orderBy: ({ createdAt: "desc" } | { id: "desc" })[];
      take: number;
      select: typeof NOTE_SELECT;
    }): Promise<KanbanBoardNoteView[]>;
    count(args: { where: { organizationId: string; kind: OperationCycleKind } }): Promise<number>;
    create(args: {
      data: { organizationId: string; kind: OperationCycleKind; text: string };
      select: typeof NOTE_SELECT;
    }): Promise<KanbanBoardNoteView>;
    deleteMany(args: { where: { id: string; organizationId: string } }): Promise<{ count: number }>;
  };
};

/** Notas de um quadro, a mais nova primeiro. */
export async function loadKanbanBoardNotes(
  organizationId: string,
  kind: OperationCycleKind,
  db: KanbanNotesDb = prisma,
): Promise<KanbanBoardNoteView[]> {
  return db.kanbanBoardNote.findMany({
    where: { organizationId, kind },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: kanbanNotesConfig.maxPerBoard,
    select: NOTE_SELECT,
  });
}

/** Para a carga da página do quadro: sem as notas, o quadro abre igual (com
 * o painel vazio); a falha fica no log. */
export async function loadKanbanBoardNotesOrEmpty(
  organizationId: string,
  kind: OperationCycleKind,
): Promise<KanbanBoardNoteView[]> {
  try {
    return await loadKanbanBoardNotes(organizationId, kind);
  } catch (error) {
    logServerError(`kanban notes load (${kind})`, error);
    return [];
  }
}

export type CreateKanbanNoteResult =
  | { ok: true; note: KanbanBoardNoteView }
  | { ok: false; reason: "limit" };

/**
 * Cria uma nota no quadro. O teto é conferido antes de gravar; duas pessoas
 * criando no mesmo instante podem passar dele por uma nota, o que é aceitável
 * (o teto só protege o tamanho da lista que a tela carrega).
 */
export async function createKanbanBoardNote(
  organizationId: string,
  kind: OperationCycleKind,
  text: string,
  db: KanbanNotesDb = prisma,
): Promise<CreateKanbanNoteResult> {
  const count = await db.kanbanBoardNote.count({ where: { organizationId, kind } });
  if (count >= kanbanNotesConfig.maxPerBoard) return { ok: false, reason: "limit" };
  const note = await db.kanbanBoardNote.create({
    data: { organizationId, kind, text },
    select: NOTE_SELECT,
  });
  return { ok: true, note };
}

export type DeleteKanbanNoteResult = { ok: true } | { ok: false; reason: "not_found" };

/** Apaga uma nota **desta organização**: o tenant vai no `where`, então o id
 * de uma nota de outra organização não apaga nada (`not_found`). */
export async function deleteKanbanBoardNote(
  organizationId: string,
  id: string,
  db: KanbanNotesDb = prisma,
): Promise<DeleteKanbanNoteResult> {
  const { count } = await db.kanbanBoardNote.deleteMany({ where: { id, organizationId } });
  return count === 0 ? { ok: false, reason: "not_found" } : { ok: true };
}
