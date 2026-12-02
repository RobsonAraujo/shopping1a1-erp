import type { OperationCycleKind, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/db";
import {
  FULL_BOARD_COLUMNS,
  FULL_STATUS_LABELS,
  PURCHASE_BOARD_COLUMNS,
  PURCHASE_STATUS_LABELS,
} from "@/lib/compras/board/replenishment-cycle";
import { withoutInactiveProductCycles } from "@/lib/compras/board/board-visible-cycles";
import {
  parseKanbanAppearance,
  type KanbanAppearance,
} from "@/lib/kanban/kanban-column-colors";
import { loadInactiveProductMlItemIds } from "@/lib/products/product-resolver";

export type KanbanColumnRow = {
  id: string;
  kind: OperationCycleKind;
  label: string;
  position: number;
  isLocked: boolean;
  isCollapsed: boolean;
};

function defaultColumnsForKind(kind: OperationCycleKind): string[] {
  const statuses = kind === "purchase" ? PURCHASE_BOARD_COLUMNS : FULL_BOARD_COLUMNS;
  const labels = kind === "purchase" ? PURCHASE_STATUS_LABELS : FULL_STATUS_LABELS;
  return statuses.map((status) => labels[status]);
}

function toRow(column: {
  id: string;
  kind: OperationCycleKind;
  label: string;
  position: number;
  isLocked: boolean;
  isCollapsed: boolean;
}): KanbanColumnRow {
  return {
    id: column.id,
    kind: column.kind,
    label: column.label,
    position: column.position,
    isLocked: column.isLocked,
    isCollapsed: column.isCollapsed,
  };
}

/**
 * Cria as colunas default (mesmos nomes/ordem de hoje) pra uma org+kind que
 * ainda não tem nenhuma linha em `KanbanColumn`, e faz todo `ReplenishmentCycle`
 * ativo dessa org+kind apontar pra coluna certa: `status === final do kind` vai
 * pra última coluna (travada), qualquer outro status ativo vai pra primeira
 * (travada) — hoje só existem 2 valores de status realmente distintos por
 * ciclo ativo (ver comentário no schema), então essa correspondência já
 * cobre 100% dos casos existentes sem precisar inspecionar status intermediário.
 */
async function materializeDefaultColumns(
  organizationId: string,
  kind: OperationCycleKind,
): Promise<KanbanColumnRow[]> {
  const labels = defaultColumnsForKind(kind);

  return prisma.$transaction(async (tx) => {
    // Corrida entre 2 requests concorrentes materializando a mesma org+kind
    // pela primeira vez. Só reler dentro da transação não basta: em READ
    // COMMITTED as duas enxergam "nenhuma coluna" e as duas criam. A trava
    // (liberada no fim da transação) serializa — quem chega segundo espera e
    // aí sim encontra as linhas já criadas.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`kanban-columns:${organizationId}:${kind}`}))`;
    const existing = await tx.kanbanColumn.findMany({
      where: { organizationId, kind },
      orderBy: { position: "asc" },
    });
    if (existing.length > 0) return existing.map(toRow);

    const created = await Promise.all(
      labels.map((label, index) =>
        tx.kanbanColumn.create({
          data: {
            organizationId,
            kind,
            label,
            position: index,
            isLocked: index === 0 || index === labels.length - 1,
          },
        }),
      ),
    );
    const firstColumnId = created[0].id;
    const lastColumnId = created[created.length - 1].id;
    const finalStatus = kind === "purchase" ? "ordered" : "collected";

    await tx.replenishmentCycle.updateMany({
      where: { organizationId, kind, status: finalStatus },
      data: { columnId: lastColumnId },
    });
    await tx.replenishmentCycle.updateMany({
      where: {
        organizationId,
        kind,
        status: { notIn: [finalStatus, "completed"] },
      },
      data: { columnId: firstColumnId },
    });

    return created.map(toRow);
  });
}

/** Colunas da org+kind, ordenadas por posição — materializa os defaults na
 * primeira leitura (mesmo padrão de "ensure" lazy já usado no projeto, ex.
 * `ensureCompanySettings`). */
export async function loadOrMaterializeKanbanColumns(
  organizationId: string,
  kind: OperationCycleKind,
): Promise<KanbanColumnRow[]> {
  const existing = await prisma.kanbanColumn.findMany({
    where: { organizationId, kind },
    orderBy: { position: "asc" },
  });
  if (existing.length > 0) return existing.map(toRow);
  return materializeDefaultColumns(organizationId, kind);
}

export function firstColumn(columns: KanbanColumnRow[]): KanbanColumnRow | undefined {
  return columns[0];
}

export function lastColumn(columns: KanbanColumnRow[]): KanbanColumnRow | undefined {
  return columns[columns.length - 1];
}

export async function createKanbanColumn(
  organizationId: string,
  kind: OperationCycleKind,
  label: string,
): Promise<KanbanColumnRow> {
  const columns = await loadOrMaterializeKanbanColumns(organizationId, kind);
  // Nova coluna entra sempre logo antes da última (travada) — nunca depois.
  const insertPosition = Math.max(columns.length - 1, 1);

  return prisma.$transaction(async (tx) => {
    await tx.kanbanColumn.updateMany({
      where: { organizationId, kind, position: { gte: insertPosition } },
      data: { position: { increment: 1 } },
    });
    const created = await tx.kanbanColumn.create({
      data: { organizationId, kind, label, position: insertPosition, isLocked: false },
    });
    return toRow(created);
  });
}

export async function renameKanbanColumn(
  organizationId: string,
  id: string,
  label: string,
): Promise<KanbanColumnRow> {
  const updated = await prisma.kanbanColumn.update({
    where: { id, organizationId },
    data: { label },
  });
  return toRow(updated);
}

/** Preferência compartilhada da organização (colapsar/expandir), persistida
 * aqui em vez de localStorage — o servidor já manda o estado certo no
 * primeiro paint, sem o "piscar" de esperar o client ler o valor depois de
 * montar. */
export async function setKanbanColumnCollapsed(
  organizationId: string,
  id: string,
  isCollapsed: boolean,
): Promise<KanbanColumnRow> {
  const updated = await prisma.kanbanColumn.update({
    where: { id, organizationId },
    data: { isCollapsed },
  });
  return toRow(updated);
}

/** Reescreve a posição de todas as colunas do kind numa transação — chamado
 * ao soltar o drag de reordenar. `orderedIds` precisa conter exatamente as
 * colunas já existentes desse org+kind (validado pelo caller). */
export async function reorderKanbanColumns(
  organizationId: string,
  kind: OperationCycleKind,
  orderedIds: string[],
): Promise<KanbanColumnRow[]> {
  return prisma.$transaction(async (tx) => {
    await Promise.all(
      orderedIds.map((id, index) =>
        tx.kanbanColumn.update({
          where: { id, organizationId, kind },
          data: { position: index },
        }),
      ),
    );
    const rows = await tx.kanbanColumn.findMany({
      where: { organizationId, kind },
      orderBy: { position: "asc" },
    });
    return rows.map(toRow);
  });
}

export type DeleteKanbanColumnResult =
  | { ok: true }
  | { ok: false; error: "locked" | "not_found" }
  /** `cardCount` vem do banco: o board pode desenhar menos cards do que a
   * coluna tem (card de fornecedor no Compras, kit, anúncio que o ML não
   * devolveu), então a tela usa este número para pedir o destino. */
  | { ok: false; error: "needs_destination"; cardCount: number };

/** Leituras de `countColumnBoardCycles`, por parâmetro para o teste trocar
 * por falsos sem banco. */
export type ColumnBoardCyclesDeps = {
  findOpenCycleItemIds(organizationId: string, columnId: string): Promise<string[]>;
  loadInactiveIds(organizationId: string, mlItemIds: string[]): Promise<Set<string>>;
};

const defaultColumnBoardCyclesDeps: ColumnBoardCyclesDeps = {
  async findOpenCycleItemIds(organizationId, columnId) {
    const rows = await prisma.replenishmentCycle.findMany({
      where: { organizationId, columnId, status: { not: "completed" } },
      select: { mlItemId: true },
    });
    return rows.map((row) => row.mlItemId);
  },
  loadInactiveIds: (organizationId, mlItemIds) =>
    loadInactiveProductMlItemIds(organizationId, mlItemIds),
};

/** Quantos cards a coluna tem **no board**: os ciclos abertos nela, menos os
 * de produto desativado (o board não mostra esses, então o usuário não teria
 * como movê-los e a coluna ficaria impossível de excluir). */
export async function countColumnBoardCycles(
  organizationId: string,
  columnId: string,
  deps: ColumnBoardCyclesDeps = defaultColumnBoardCyclesDeps,
): Promise<number> {
  const itemIds = await deps.findOpenCycleItemIds(organizationId, columnId);
  if (itemIds.length === 0) return 0;
  const inactiveIds = await deps.loadInactiveIds(organizationId, itemIds);
  const cycles = itemIds.map((mlItemId) => ({ mlItemId }));
  return withoutInactiveProductCycles(cycles, inactiveIds).length;
}

/** Exclui uma coluna não travada **vazia no board**. Com cards, devolve
 * `needs_destination`: quem chama realoca antes com `relocateColumnCycles`
 * (em `replenishment-cycle-data.ts`), que aplica a mesma regra de status do
 * drag — mover cards pra coluna final sem passar por ela deixava o status
 * inconsistente. Ciclos que ainda apontam pra coluna e não aparecem no board
 * (já completados, ou de produto desativado) ficam com `columnId` nulo
 * (`onDelete: SetNull`); se o produto for reativado, o card volta na
 * primeira coluna. */
export async function deleteKanbanColumn(
  organizationId: string,
  id: string,
): Promise<DeleteKanbanColumnResult> {
  const column = await prisma.kanbanColumn.findFirst({ where: { id, organizationId } });
  if (!column) return { ok: false, error: "not_found" };
  if (column.isLocked) return { ok: false, error: "locked" };

  const cardCount = await countColumnBoardCycles(organizationId, id);
  if (cardCount > 0) return { ok: false, error: "needs_destination", cardCount };

  await prisma.$transaction(async (tx) => {
    await tx.kanbanColumn.delete({ where: { id, organizationId } });
    // Fecha o buraco na sequência de posições, senão "criar coluna" (que
    // insere em `columns.length - 1`) pode colidir com uma posição livre.
    await tx.kanbanColumn.updateMany({
      where: { organizationId, kind: column.kind, position: { gt: column.position } },
      data: { position: { decrement: 1 } },
    });
  });

  return { ok: true };
}

export type KanbanBoardSettingsRow = {
  background: string;
  appearance: KanbanAppearance;
};

const BOARD_SETTINGS_SELECT = {
  background: true,
  appearance: true,
} as const;

function toSettingsRow(row: {
  background: string;
  appearance: Prisma.JsonValue;
}): KanbanBoardSettingsRow {
  return {
    background: row.background,
    appearance: parseKanbanAppearance(row.appearance),
  };
}

/** Cor de fundo + aparência das colunas do board (Kanban de
 * Compras ou Operações Full), compartilhadas pela organização — igual a um
 * board no Trello. Materializa uma linha default na primeira leitura. */
export async function loadOrMaterializeKanbanBoardSettings(
  organizationId: string,
  kind: OperationCycleKind,
): Promise<KanbanBoardSettingsRow> {
  const existing = await prisma.kanbanBoardSettings.findUnique({
    where: { organizationId_kind: { organizationId, kind } },
    select: BOARD_SETTINGS_SELECT,
  });
  if (existing) return toSettingsRow(existing);

  const created = await prisma.kanbanBoardSettings.upsert({
    where: { organizationId_kind: { organizationId, kind } },
    create: { organizationId, kind },
    update: {},
    select: BOARD_SETTINGS_SELECT,
  });
  return toSettingsRow(created);
}

export async function setKanbanBoardBackground(
  organizationId: string,
  kind: OperationCycleKind,
  background: string,
): Promise<KanbanBoardSettingsRow> {
  const updated = await prisma.kanbanBoardSettings.upsert({
    where: { organizationId_kind: { organizationId, kind } },
    create: { organizationId, kind, background },
    update: { background },
    select: BOARD_SETTINGS_SELECT,
  });
  return toSettingsRow(updated);
}

export async function setKanbanBoardAppearance(
  organizationId: string,
  kind: OperationCycleKind,
  appearance: KanbanAppearance,
): Promise<KanbanBoardSettingsRow> {
  const json = appearance as Prisma.InputJsonValue;
  const updated = await prisma.kanbanBoardSettings.upsert({
    where: { organizationId_kind: { organizationId, kind } },
    create: { organizationId, kind, appearance: json },
    update: { appearance: json },
    select: BOARD_SETTINGS_SELECT,
  });
  return toSettingsRow(updated);
}
