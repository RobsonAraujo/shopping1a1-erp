import { prisma } from "@/lib/db/db";
import { logServerError } from "@/lib/infra/server-public-error";
import { mapWithConcurrency } from "@/lib/mercadolibre/concurrency";
import { toDbSellerId } from "@/lib/mercadolibre/account/seller-id";
import { StockActionError } from "@/lib/stock/ledger/stock-actions";
import { writeCountLineResults } from "@/lib/stock/counts/stock-count-lines";
import { computeCountTiming, PENDING_LOOKBACK_DAYS, type TimingMovement } from "@/lib/stock/counts/stock-count-timing";
import { countLineAdjustment } from "@/lib/stock/counts/stock-count-view";
import { clearFullDeficit } from "@/lib/stock/sync/stock-full-inbound";
import { insertMovements, LEDGER_TX_OPTIONS, lockOrganizationLedger } from "@/lib/stock/ledger/stock-ledger";
import { fetchShipmentDispatch, type ShipmentDispatch } from "@/lib/stock/sync/stock-ml-read";
import { runStockSyncForSeller, StockSyncBusyError } from "@/lib/stock/sync/stock-sync";

/**
 * Prévia e aprovação de um inventário: cada produto congela na hora em que a
 * contagem dele foi digitada (regra em `stock-count-timing.ts`).
 *
 * 1. Sincroniza as vendas antes: toda venda até agora precisa estar no livro.
 * 2. Lê no ML a hora em que saiu cada envio que pode ter estado na prateleira
 *    na hora da contagem (fora da transação: chamada ao ML nunca segura o
 *    livro).
 * 3. Calcula o ajuste de cada linha. A aprovação grava tudo numa transação
 *    só, conferindo antes que a contagem não mudou no meio.
 */

const DAY_MS = 86_400_000;
const SHIPMENT_CONCURRENCY = 6;

export type CountApprovalLine = {
  stockItemId: string;
  title: string;
  sku: string | null;
  countedQty: number;
  /** A caminho do Full informado na linha. */
  inTransitQty: number | null;
  /** Hora usada na conta (a da contagem; a abertura em linha contada antes do campo existir). */
  countedAt: string;
  countedAtKnown: boolean;
  ownAtCount: number;
  pendingAtCount: number;
  expectedAtCount: number;
  adjustment: number;
  /** O ajuste pela conta antiga (tudo na hora da abertura): mostra quando a hora da contagem mudou o resultado. */
  openingAdjustment: number;
  salesBeforeCount: number;
  salesAfterCount: number;
  otherMovementsAfterCount: number;
  unitCost: number | null;
  /** Depósito Flex/Agência agora (lido do ML), para avisar quando o galpão fica abaixo dele. */
  depositNow: number | null;
  /** Total no galpão depois do ajuste. */
  ownAfter: number;
};

export type CountApprovalPlan = {
  countId: string;
  lines: CountApprovalLine[];
  /** Envios que não deu para ler no ML: a venda conta como saída da prateleira (conservador). */
  unreadShipments: number;
};

type ApprovalInput = {
  organizationId: string;
  countId: string;
  mlUserId: number;
  accessToken: string;
};

async function loadCountedLines(organizationId: string, countId: string) {
  const count = await prisma.stockCount.findFirst({
    where: { id: countId, organizationId },
    select: {
      id: true,
      status: true,
      referenceAt: true,
      lines: {
        where: { countedQty: { not: null } },
        orderBy: { position: "asc" },
        select: {
          stockItemId: true,
          title: true,
          sku: true,
          countedQty: true,
          countedAt: true,
          inTransitQty: true,
          unitCost: true,
          expectedOwnQty: true,
          pendingShipmentQty: true,
        },
      },
    },
  });
  if (!count) throw new StockActionError("count_not_found");
  if (count.status !== "counting") throw new StockActionError("count_closed");
  return count;
}

async function syncSalesFirst(input: ApprovalInput): Promise<void> {
  try {
    await runStockSyncForSeller({
      organizationId: input.organizationId,
      mlUserId: input.mlUserId,
      accessToken: input.accessToken,
      positions: "touched",
    });
  } catch (err) {
    if (err instanceof StockSyncBusyError) throw new StockActionError("sync_busy");
    throw err;
  }
}

async function readDispatches(
  accessToken: string,
  shipmentIds: string[],
): Promise<{ dispatch: Map<string, ShipmentDispatch>; unread: number }> {
  const dispatch = new Map<string, ShipmentDispatch>();
  let unread = 0;
  let firstError: unknown = null;
  await mapWithConcurrency(shipmentIds, SHIPMENT_CONCURRENCY, async (id) => {
    try {
      const read = await fetchShipmentDispatch(accessToken, id);
      if (read) dispatch.set(id, read);
      else unread += 1;
    } catch (err) {
      unread += 1;
      firstError ??= err;
    }
  });
  if (firstError) logServerError("[stock/count-approval] leitura de envio", firstError);
  return { dispatch, unread };
}

/** Prévia: o ajuste que cada linha contada vai receber se o inventário for aprovado agora. */
export async function planStockCountApproval(input: ApprovalInput): Promise<CountApprovalPlan> {
  const { organizationId, countId } = input;
  const count = await loadCountedLines(organizationId, countId);
  await syncSalesFirst(input);
  if (count.lines.length === 0) return { countId, lines: [], unreadShipments: 0 };

  const countedAtOf = (line: { countedAt: Date | null }) => line.countedAt ?? count.referenceAt;
  const itemIds = count.lines.map((l) => l.stockItemId);
  const firstCount = new Date(Math.min(...count.lines.map((l) => countedAtOf(l).getTime())));
  const salesSince = new Date(firstCount.getTime() - PENDING_LOOKBACK_DAYS * DAY_MS);

  // Movimentações do galpão que importam: as lançadas depois da primeira
  // contagem (para voltar o saldo até a hora de cada uma) e as vendas da
  // janela do "a enviar". Limitado aos itens contados e ao período.
  const [balances, positions, movements] = await Promise.all([
    prisma.stockBalance.findMany({
      where: { organizationId, stockItemId: { in: itemIds } },
      select: { stockItemId: true, ownQty: true },
    }),
    prisma.stockItemMlPosition.findMany({
      where: { organizationId, stockItemId: { in: itemIds } },
      select: { stockItemId: true, depositQty: true, fetchedAt: true, error: true },
    }),
    prisma.stockMovement.findMany({
      where: {
        organizationId,
        stockItemId: { in: itemIds },
        location: "own",
        OR: [{ occurredAt: { gte: salesSince } }, { createdAt: { gt: firstCount } }],
      },
      select: {
        stockItemId: true,
        type: true,
        quantity: true,
        occurredAt: true,
        createdAt: true,
        sourceId: true,
        sourceLineKey: true,
        shipmentId: true,
      },
    }),
  ]);

  const movementsByItem = new Map<string, TimingMovement[]>();
  for (const m of movements) {
    const list = movementsByItem.get(m.stockItemId) ?? [];
    list.push(m);
    movementsByItem.set(m.stockItemId, list);
  }

  // Só os envios de vendas que podem ter estado na prateleira na hora da contagem.
  const shipmentIds = new Set<string>();
  for (const line of count.lines) {
    const t = countedAtOf(line).getTime();
    for (const m of movementsByItem.get(line.stockItemId) ?? []) {
      const soldAt = m.occurredAt.getTime();
      if (m.type === "sale" && m.shipmentId && soldAt <= t && soldAt >= t - PENDING_LOOKBACK_DAYS * DAY_MS) {
        shipmentIds.add(m.shipmentId);
      }
    }
  }
  const { dispatch, unread } = await readDispatches(input.accessToken, [...shipmentIds]);

  const ownById = new Map(balances.map((b) => [b.stockItemId, b.ownQty]));
  const depositById = new Map(
    positions.map((p) => [p.stockItemId, p.fetchedAt && !p.error ? p.depositQty : null]),
  );
  const lines = count.lines.map((line): CountApprovalLine => {
    const countedQty = line.countedQty ?? 0;
    const ownNow = ownById.get(line.stockItemId) ?? 0;
    const timing = computeCountTiming({
      countedQty,
      inTransitQty: line.inTransitQty,
      countedAt: countedAtOf(line),
      openedAt: count.referenceAt,
      ownNow,
      movements: movementsByItem.get(line.stockItemId) ?? [],
      dispatch,
    });
    return {
      stockItemId: line.stockItemId,
      title: line.title,
      sku: line.sku,
      countedQty,
      inTransitQty: line.inTransitQty,
      countedAt: countedAtOf(line).toISOString(),
      countedAtKnown: line.countedAt != null,
      ...timing,
      openingAdjustment: countLineAdjustment(line) ?? 0,
      unitCost: line.unitCost == null ? null : Number(line.unitCost),
      depositNow: depositById.get(line.stockItemId) ?? null,
      ownAfter: ownNow + timing.adjustment,
    };
  });
  return { countId, lines, unreadShipments: unread };
}

/** Aprova: cada ajuste vira uma movimentação "Inventário" (e consome ou devolve lote, como qualquer saída/entrada). */
export async function approveStockCount(input: ApprovalInput): Promise<{ adjusted: number }> {
  const { organizationId, countId } = input;
  const plan = await planStockCountApproval(input);
  if (plan.lines.length === 0) throw new StockActionError("invalid_input");
  const by = toDbSellerId(input.mlUserId);
  const planned = new Map(plan.lines.map((l) => [l.stockItemId, l]));

  return prisma.$transaction(async (tx) => {
    await lockOrganizationLedger(tx, organizationId);
    const fresh = await tx.stockCount.findFirst({
      where: { id: countId, organizationId },
      select: {
        status: true,
        referenceAt: true,
        lines: {
          where: { countedQty: { not: null } },
          select: { stockItemId: true, countedQty: true, countedAt: true, inTransitQty: true, note: true },
        },
      },
    });
    if (!fresh) throw new StockActionError("count_not_found");
    if (fresh.status !== "counting") throw new StockActionError("count_closed");
    // Alguém digitou entre a prévia e a gravação: a conta precisa ser refeita.
    const unchanged =
      fresh.lines.length === plan.lines.length &&
      fresh.lines.every((l) => {
        const p = planned.get(l.stockItemId);
        if (p == null || p.countedQty !== l.countedQty || p.inTransitQty !== l.inTransitQty) return false;
        return p.countedAtKnown ? l.countedAt?.toISOString() === p.countedAt : l.countedAt == null;
      });
    if (!unchanged) throw new StockActionError("count_changed");

    const now = new Date();
    const reason = `Inventário de ${fresh.referenceAt.toISOString().slice(0, 10)}`;
    const noteById = new Map(fresh.lines.map((l) => [l.stockItemId, l.note]));
    const movements = plan.lines
      .filter((l) => l.adjustment !== 0)
      .map((l) => ({
        stockItemId: l.stockItemId,
        type: "inventory_count" as const,
        location: "own" as const,
        quantity: l.adjustment,
        occurredAt: now,
        sourceType: "inventory" as const,
        sourceId: countId,
        sourceLineKey: l.stockItemId,
        reason,
        note: noteById.get(l.stockItemId) ?? null,
        createdByMlUserId: by,
      }));
    await writeCountLineResults(
      tx,
      organizationId,
      countId,
      plan.lines.map((l) => ({
        stockItemId: l.stockItemId,
        adjustmentQty: l.adjustment,
        expectedAtCountQty: l.expectedAtCount,
      })),
      now,
    );
    await insertMovements(tx, organizationId, movements);
    // O galpão contado vira a verdade: a queda do Full ainda sem explicação não absorve mais as próximas entradas.
    await clearFullDeficit(tx, organizationId, plan.lines.map((l) => l.stockItemId));
    await tx.stockCount.update({
      where: { id: countId },
      data: { status: "approved", approvedAt: now, approvedByMlUserId: by },
    });
    return { adjusted: movements.length };
  }, LEDGER_TX_OPTIONS);
}
