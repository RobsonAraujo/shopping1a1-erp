import { prisma } from "@/lib/db/db";
import { Prisma } from "@/generated/prisma";
import { StockActionError } from "@/lib/stock/ledger/stock-actions";
import { nextCountedAt } from "@/lib/stock/counts/stock-count-timing";
import type { TransactionClient } from "@/lib/stock/ledger/stock-ledger";

/**
 * Escrita das linhas de um inventário: a digitação (contado, observação e a
 * hora da contagem) e o resultado da aprovação. Sempre uma query só
 * (`UPDATE … FROM (VALUES …)`, no padrão de `recomputeOwnBalances`), nunca
 * uma por linha. Cada valor leva o tipo explícito: sem isso o Postgres trata
 * o parâmetro do VALUES como texto.
 */

type Db = TransactionClient | typeof prisma;

export type CountedLineInput = {
  stockItemId: string;
  countedQty: number | null;
  /** A caminho do Full; ausente mantém o que estava. */
  inTransitQty?: number | null;
  note: string | null;
};

type CountedLineRow = {
  stockItemId: string;
  countedQty: number | null;
  countedAt: Date | null;
  inTransitQty: number | null;
  note: string | null;
};

async function writeCountedLines(
  db: Db,
  organizationId: string,
  countId: string,
  rows: CountedLineRow[],
  now: Date,
): Promise<void> {
  const values = rows.map(
    (r) =>
      Prisma.sql`(${r.stockItemId}::text, ${r.countedQty}::int, ${r.countedAt}::timestamp(3), ${r.inTransitQty}::int, ${r.note}::text)`,
  );
  await db.$executeRaw`
    UPDATE "stock_count_lines" AS l
    SET "counted_qty" = v."counted_qty", "counted_at" = v."counted_at", "in_transit_qty" = v."in_transit_qty",
        "note" = v."note", "updated_at" = ${now}
    FROM (VALUES ${Prisma.join(values)}) AS v("stock_item_id", "counted_qty", "counted_at", "in_transit_qty", "note")
    WHERE l."organization_id" = ${organizationId}
      AND l."count_id" = ${countId}
      AND l."stock_item_id" = v."stock_item_id"`;
}

/**
 * Salva o que foi contado. A hora da contagem é a da primeira digitação de
 * cada linha (`nextCountedAt`). Devolve a hora de cada linha salva, para a
 * tela mostrar "contado às 14:32".
 */
export async function saveStockCountLines(input: {
  organizationId: string;
  countId: string;
  lines: CountedLineInput[];
  now?: Date;
}): Promise<{ countedAt: Record<string, string | null> }> {
  const { organizationId, countId } = input;
  const now = input.now ?? new Date();
  const count = await prisma.stockCount.findFirst({
    where: { id: countId, organizationId },
    select: { status: true },
  });
  if (!count) throw new StockActionError("count_not_found");
  if (count.status !== "counting") throw new StockActionError("count_closed");
  const validQty = (n: number | null | undefined) => n == null || (Number.isInteger(n) && n >= 0);
  for (const line of input.lines) {
    if (!validQty(line.countedQty) || !validQty(line.inTransitQty)) throw new StockActionError("invalid_input");
  }

  // O mesmo produto duas vezes no envio: vale o último.
  const nextByItem = new Map(input.lines.map((line) => [line.stockItemId, line]));
  const current = await prisma.stockCountLine.findMany({
    where: { organizationId, countId, stockItemId: { in: [...nextByItem.keys()] } },
    select: { stockItemId: true, countedQty: true, countedAt: true, inTransitQty: true },
  });
  const rows: CountedLineRow[] = [];
  for (const previous of current) {
    const next = nextByItem.get(previous.stockItemId);
    if (!next) continue;
    const note = next.note?.trim() ? next.note.trim().slice(0, 300) : null;
    rows.push({
      stockItemId: previous.stockItemId,
      countedQty: next.countedQty,
      note,
      countedAt: nextCountedAt(previous, next.countedQty, now),
      inTransitQty: next.inTransitQty === undefined ? previous.inTransitQty : next.inTransitQty,
    });
  }
  if (rows.length > 0) await writeCountedLines(prisma, organizationId, countId, rows, now);
  return {
    countedAt: Object.fromEntries(rows.map((r) => [r.stockItemId, r.countedAt?.toISOString() ?? null])),
  };
}

/** Grava, na aprovação, o ajuste e o esperado na hora da contagem de cada linha contada. */
export async function writeCountLineResults(
  tx: TransactionClient,
  organizationId: string,
  countId: string,
  rows: Array<{ stockItemId: string; adjustmentQty: number; expectedAtCountQty: number }>,
  now: Date,
): Promise<void> {
  if (rows.length === 0) return;
  const values = rows.map(
    (r) => Prisma.sql`(${r.stockItemId}::text, ${r.adjustmentQty}::int, ${r.expectedAtCountQty}::int)`,
  );
  await tx.$executeRaw`
    UPDATE "stock_count_lines" AS l
    SET "adjustment_qty" = v."adjustment_qty", "expected_at_count_qty" = v."expected_at_count_qty", "updated_at" = ${now}
    FROM (VALUES ${Prisma.join(values)}) AS v("stock_item_id", "adjustment_qty", "expected_at_count_qty")
    WHERE l."organization_id" = ${organizationId}
      AND l."count_id" = ${countId}
      AND l."stock_item_id" = v."stock_item_id"`;
}
