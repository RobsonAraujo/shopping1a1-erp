import { prisma } from "@/lib/db/db";
import { Prisma } from "@/generated/prisma";
import { toDbSellerId } from "@/lib/mercadolibre/account/seller-id";
import { StockActionError } from "@/lib/stock/ledger/stock-actions";
import {
  fullExplainedEffect,
  medianByTotal,
  stepFullAccount,
  type FullAccountState,
} from "@/lib/stock/sync/stock-full-account";
import {
  insertMovements,
  LEDGER_TX_OPTIONS,
  lockOrganizationLedger,
  recordMovements,
  type MovementInput,
  type TransactionClient,
} from "@/lib/stock/ledger/stock-ledger";
import {
  combineStockItemReads,
  type FulfillmentRead,
  type StockItemMlRead,
  type UserProductStockRead,
} from "@/lib/stock/sync/stock-ml-read";

/**
 * Entrada automática no Full: a conta do Full (`stock-full-account.ts`)
 * aplicada às leituras do ML que já acontecem (`stock-positions.ts`). Sem
 * cron: roda quando alguém usa a Maipo.
 *
 * 1. Na leitura de cada item, uma prévia da conta (sem travar o livro). Se o
 *    Full subiu além do que as vendas explicam, lê o Full mais duas vezes e
 *    fica com a do meio (`confirmFullRead`).
 * 2. No fim da leitura, uma transação só com o livro travado refaz a conta com
 *    os números de agora, grava as entradas ("Entrou no Full") e a conta de
 *    cada item. Subida que não foi confirmada espera a próxima leitura.
 */

type Db = TransactionClient | typeof prisma;

/** Soma de `fullExplainedEffect` de todas as movimentações de cada item. */
export async function loadFullExplained(db: Db, organizationId: string, stockItemIds: string[]): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (stockItemIds.length === 0) return result;
  const groups = await db.stockMovement.groupBy({
    by: ["stockItemId", "type", "location"],
    where: {
      organizationId,
      stockItemId: { in: stockItemIds },
      OR: [
        { location: "full", type: { in: ["sale", "sale_reversal"] }, NOT: { sourceLineKey: { contains: "#" } } },
        { location: "own", type: { in: ["full_return", "full_transfer"] } },
      ],
    },
    _sum: { quantity: true },
  });
  for (const g of groups) {
    const effect = fullExplainedEffect({
      type: g.type,
      location: g.location,
      quantity: g._sum.quantity ?? 0,
      sourceLineKey: "",
    });
    result.set(g.stockItemId, (result.get(g.stockItemId) ?? 0) + effect);
  }
  return result;
}

export async function loadFullAccountStates(
  db: Db,
  organizationId: string,
  stockItemIds: string[],
): Promise<Map<string, FullAccountState>> {
  if (stockItemIds.length === 0) return new Map();
  const rows = await db.stockItemMlPosition.findMany({
    where: { organizationId, stockItemId: { in: stockItemIds } },
    select: { stockItemId: true, fullAccountedQty: true, fullAccountedSales: true, fullDeficitQty: true },
  });
  const states = new Map<string, FullAccountState>();
  for (const r of rows) {
    if (r.fullAccountedQty == null || r.fullAccountedSales == null) continue;
    states.set(r.stockItemId, {
      accountedQty: r.fullAccountedQty,
      accountedSales: r.fullAccountedSales,
      deficit: r.fullDeficitQty,
    });
  }
  return states;
}

/** Prévia da conta para a leitura: o Full deste item subiu além do que as vendas explicam? */
export type FullAccountPreview = {
  risen: (stockItemId: string, totalNow: number) => boolean;
};

export async function loadFullAccountPreview(organizationId: string, stockItemIds: string[]): Promise<FullAccountPreview> {
  const [states, explained] = await Promise.all([
    loadFullAccountStates(prisma, organizationId, stockItemIds),
    loadFullExplained(prisma, organizationId, stockItemIds),
  ]);
  return {
    risen: (stockItemId, totalNow) => {
      const previous = states.get(stockItemId);
      if (!previous) return false;
      return stepFullAccount({ previous, totalNow, explainedNow: explained.get(stockItemId) ?? 0 }).arrived > 0;
    },
  };
}

/**
 * Lê o Full do item mais duas vezes e fica com a leitura do meio (as réplicas
 * da API do Full às vezes discordam por alguns segundos).
 */
export async function confirmFullRead(input: {
  first: StockItemMlRead;
  userProducts: UserProductStockRead[];
  inventoryIds: string[];
  hasFull: boolean;
  readInventory: (inventoryId: string) => Promise<FulfillmentRead>;
}): Promise<StockItemMlRead> {
  const reads = [input.first];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    const fulfillment = await Promise.all(input.inventoryIds.map(input.readInventory));
    reads.push(combineStockItemReads({ userProducts: input.userProducts, fulfillment, hasFull: input.hasFull }));
  }
  return medianByTotal(reads, (r) => r.fullTotalQty ?? 0);
}

/** Total do Full lido de um item. `confirmed`: se subiu, a subida já foi conferida com mais leituras. */
export type FullAccountRead = { stockItemId: string; totalNow: number; confirmed: boolean };

function arrivalNote(previous: FullAccountState, totalNow: number, explainedNow: number): string {
  const explained = explainedNow - previous.accountedSales;
  const sign = explained > 0 ? "+" : explained < 0 ? "−" : "";
  return `O Full foi de ${previous.accountedQty} para ${totalNow}; vendas Full e retiradas explicam ${sign}${Math.abs(explained)}.`;
}

async function writeFullAccountStates(
  tx: TransactionClient,
  organizationId: string,
  rows: Array<{ stockItemId: string; state: FullAccountState }>,
  now: Date,
): Promise<void> {
  if (rows.length === 0) return;
  const values = rows.map(
    (r) =>
      Prisma.sql`(${r.stockItemId}::text, ${r.state.accountedQty}::int, ${r.state.accountedSales}::int, ${r.state.deficit}::int)`,
  );
  await tx.$executeRaw`
    UPDATE "stock_item_ml_positions" AS p
    SET "full_accounted_qty" = v."qty", "full_accounted_sales" = v."sales", "full_deficit_qty" = v."deficit",
        "full_accounted_at" = ${now}, "updated_at" = ${now}
    FROM (VALUES ${Prisma.join(values)}) AS v("stock_item_id", "qty", "sales", "deficit")
    WHERE p."organization_id" = ${organizationId} AND p."stock_item_id" = v."stock_item_id"`;
}

function sameState(a: FullAccountState, b: FullAccountState): boolean {
  return a.accountedQty === b.accountedQty && a.accountedSales === b.accountedSales && a.deficit === b.deficit;
}

/**
 * Refaz a conta com o livro travado e grava: as entradas no Full (baixam o
 * Total no galpão, sem mexer no custo) e a conta de cada item lido.
 */
export async function accountFullArrivals(input: {
  organizationId: string;
  reads: FullAccountRead[];
  now?: Date;
}): Promise<{ arrivedUnits: number; items: number }> {
  const { organizationId, reads } = input;
  if (reads.length === 0) return { arrivedUnits: 0, items: 0 };
  const now = input.now ?? new Date();
  return prisma.$transaction(async (tx) => {
    await lockOrganizationLedger(tx, organizationId);
    const ids = reads.map((r) => r.stockItemId);
    const states = await loadFullAccountStates(tx, organizationId, ids);
    const explained = await loadFullExplained(tx, organizationId, ids);
    const movements: MovementInput[] = [];
    const updates: Array<{ stockItemId: string; state: FullAccountState }> = [];
    let arrivedUnits = 0;
    for (const read of reads) {
      const previous = states.get(read.stockItemId) ?? null;
      const explainedNow = explained.get(read.stockItemId) ?? 0;
      const step = stepFullAccount({ previous, totalNow: read.totalNow, explainedNow });
      // Subida sem confirmação: a conta espera a próxima leitura (que confirma).
      if (step.arrived > 0 && !read.confirmed) continue;
      if (step.arrived > 0 && previous) {
        arrivedUnits += step.arrived;
        movements.push({
          stockItemId: read.stockItemId,
          type: "full_inbound",
          location: "own",
          quantity: -step.arrived,
          occurredAt: now,
          sourceType: "ml_fulfillment",
          sourceId: `${read.stockItemId}:${now.toISOString()}`,
          reason: "Entrou no Full (automático)",
          note: arrivalNote(previous, read.totalNow, explainedNow),
        });
      }
      if (!previous || !sameState(previous, step.next)) updates.push({ stockItemId: read.stockItemId, state: step.next });
    }
    if (movements.length > 0) await insertMovements(tx, organizationId, movements);
    await writeFullAccountStates(tx, organizationId, updates, now);
    return { arrivedUnits, items: movements.length };
  }, LEDGER_TX_OPTIONS);
}

/**
 * Inventário aprovado: o galpão contado vira a verdade, e a queda do Full ainda
 * sem explicação (ex.: retirada que voltou e não foi registrada, já contada no
 * galpão) não absorve mais as próximas entradas.
 */
export async function clearFullDeficit(tx: TransactionClient, organizationId: string, stockItemIds: string[]): Promise<void> {
  if (stockItemIds.length === 0) return;
  await tx.stockItemMlPosition.updateMany({
    where: { organizationId, stockItemId: { in: stockItemIds }, fullDeficitQty: { not: 0 } },
    data: { fullDeficitQty: 0 },
  });
}

/**
 * Desfaz uma entrada automática no Full (ex.: devolução de cliente que voltou
 * direto para o Full e a conta tomou por envio do galpão). Devolve as
 * unidades ao Total no galpão, sem mexer no custo.
 */
export async function undoFullInbound(input: {
  organizationId: string;
  movementId: string;
  mlUserId: number;
}): Promise<void> {
  const original = await prisma.stockMovement.findFirst({
    where: { id: input.movementId, organizationId: input.organizationId, type: "full_inbound", sourceType: "ml_fulfillment" },
    select: { id: true, stockItemId: true, quantity: true },
  });
  if (!original) throw new StockActionError("movement_not_found");
  const created = await recordMovements(input.organizationId, [
    {
      stockItemId: original.stockItemId,
      type: "full_inbound",
      location: "own",
      quantity: -original.quantity,
      occurredAt: new Date(),
      sourceType: "manual",
      sourceId: original.id,
      sourceLineKey: "undo",
      reason: "Desfeito: não veio do galpão",
      createdByMlUserId: toDbSellerId(input.mlUserId),
    },
  ]);
  if (created.length === 0) throw new StockActionError("movement_undone");
}

/** Das entradas automáticas no Full pedidas, as que já foram desfeitas. */
export async function loadUndoneFullInbounds(organizationId: string, movementIds: string[]): Promise<Set<string>> {
  if (movementIds.length === 0) return new Set();
  const undos = await prisma.stockMovement.findMany({
    where: { organizationId, type: "full_inbound", sourceType: "manual", sourceId: { in: movementIds } },
    select: { sourceId: true },
  });
  return new Set(undos.map((u) => u.sourceId));
}
