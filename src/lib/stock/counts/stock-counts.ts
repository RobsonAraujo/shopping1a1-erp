import { prisma } from "@/lib/db/db";
import { logServerError } from "@/lib/infra/server-public-error";
import { mapWithConcurrency } from "@/lib/mercadolibre/concurrency";
import { toDbSellerId } from "@/lib/mercadolibre/account/seller-id";
import { StockActionError } from "@/lib/stock/ledger/stock-actions";
import { PENDING_LOOKBACK_DAYS, wasOnShelfAt } from "@/lib/stock/counts/stock-count-timing";
import { countLineAdjustment } from "@/lib/stock/counts/stock-count-view";
import { fetchShipmentDispatch, type ShipmentDispatch } from "@/lib/stock/sync/stock-ml-read";
import { loadStockOverview } from "@/lib/stock/stock-page-data";

/**
 * Inventário (conferência física mensal).
 *
 * - **Criar:** guarda a hora de abertura e, por produto, o Total no galpão e o
 *   "a enviar" (vendido do galpão, ainda não despachado: está na prateleira).
 *   É o que a folha impressa mostra.
 * - **Contar:** cada produto congela na hora em que a contagem dele é
 *   digitada (`stock-count-lines.ts`). "Não contado" é diferente de 0.
 * - **Aprovar:** ajuste = contado − esperado na hora da contagem
 *   (`stock-count-approval.ts`), aplicado sobre o saldo de agora. Cada ajuste
 *   vira uma movimentação "Inventário" (e consome ou devolve lote, como
 *   qualquer saída/entrada).
 */

async function pendingShipmentUnits(
  organizationId: string,
  accessToken: string,
  stockItemIds: string[],
  at: Date,
): Promise<Map<string, number>> {
  const since = new Date(at.getTime() - PENDING_LOOKBACK_DAYS * 86_400_000);
  const sales = await prisma.stockMovement.findMany({
    where: {
      organizationId,
      stockItemId: { in: stockItemIds },
      type: "sale",
      location: "own",
      occurredAt: { gte: since },
      shipmentId: { not: null },
    },
    select: { stockItemId: true, quantity: true, shipmentId: true, sourceId: true, sourceLineKey: true },
  });
  if (sales.length === 0) return new Map();
  const reversed = new Set(
    (
      await prisma.stockMovement.findMany({
        where: {
          organizationId,
          type: "sale_reversal",
          sourceId: { in: [...new Set(sales.map((s) => s.sourceId))] },
        },
        select: { sourceId: true, sourceLineKey: true, stockItemId: true },
      })
    ).map((r) => `${r.sourceId}|${r.sourceLineKey}|${r.stockItemId}`),
  );
  const open = sales.filter((s) => !reversed.has(`${s.sourceId}|${s.sourceLineKey}|${s.stockItemId}`));
  const shipmentIds = [...new Set(open.map((s) => s.shipmentId as string))];
  const dispatch = new Map<string, ShipmentDispatch>();
  let firstError: unknown = null;
  await mapWithConcurrency(shipmentIds, 6, async (id) => {
    try {
      const read = await fetchShipmentDispatch(accessToken, id);
      if (read) dispatch.set(id, read);
    } catch (err) {
      // Sem a leitura, não conta como "a enviar" (o ajuste fica conservador).
      firstError ??= err;
    }
  });
  if (firstError) logServerError("[stock/counts] leitura de envio", firstError);
  const result = new Map<string, number>();
  for (const sale of open) {
    if (!wasOnShelfAt(dispatch.get(sale.shipmentId as string), at)) continue;
    result.set(sale.stockItemId, (result.get(sale.stockItemId) ?? 0) + -sale.quantity);
  }
  return result;
}

export async function createStockCount(input: {
  organizationId: string;
  mlUserId: number;
  accessToken: string;
  supplierName: string | null;
  onlyWithStock: boolean;
  blind: boolean;
}): Promise<{ countId: string }> {
  const { organizationId } = input;
  const overview = await loadStockOverview(organizationId);
  if (!overview) throw new StockActionError("not_activated");
  const rows = overview.rows.filter(
    (r) =>
      (!input.supplierName || r.supplierName === input.supplierName) &&
      (!input.onlyWithStock || r.own > 0),
  );
  if (rows.length === 0) throw new StockActionError("count_empty");

  // Dois inventários abertos com o mesmo produto aplicariam a diferença duas
  // vezes (o segundo ainda compara com o saldo de antes do primeiro). Outro
  // fornecedor pode ficar aberto ao mesmo tempo.
  const overlapping = await prisma.stockCountLine.findFirst({
    where: {
      organizationId,
      stockItemId: { in: rows.map((r) => r.stockItemId) },
      count: { status: "counting" },
    },
    select: { countId: true },
  });
  if (overlapping) throw new StockActionError("count_open_exists");

  const referenceAt = new Date();
  const pending = await pendingShipmentUnits(
    organizationId,
    input.accessToken,
    rows.map((r) => r.stockItemId),
    referenceAt,
  );

  const count = await prisma.stockCount.create({
    data: {
      organizationId,
      referenceAt,
      blind: input.blind,
      supplierName: input.supplierName,
      onlyWithStock: input.onlyWithStock,
      createdByMlUserId: toDbSellerId(input.mlUserId),
      lines: {
        create: rows.map((r, index) => ({
          organizationId,
          stockItemId: r.stockItemId,
          position: index + 1,
          title: r.title,
          sku: r.sku,
          supplierName: r.supplierName,
          expectedOwnQty: r.own,
          pendingShipmentQty: pending.get(r.stockItemId) ?? 0,
          unitCost: r.unitCost,
        })),
      },
    },
    select: { id: true },
  });
  return { countId: count.id };
}

export async function cancelStockCount(organizationId: string, countId: string): Promise<void> {
  const result = await prisma.stockCount.updateMany({
    where: { id: countId, organizationId, status: "counting" },
    data: { status: "cancelled" },
  });
  if (result.count === 0) throw new StockActionError("count_closed");
}

/**
 * Exclui um inventário ainda não aprovado (em contagem ou cancelado): some da
 * lista com o que foi digitado. Aprovado não sai: já virou movimentação.
 */
export async function deleteStockCount(organizationId: string, countId: string): Promise<void> {
  const count = await prisma.stockCount.findFirst({
    where: { id: countId, organizationId },
    select: { status: true },
  });
  if (!count) throw new StockActionError("count_not_found");
  if (count.status === "approved") throw new StockActionError("count_approved");
  const result = await prisma.stockCount.deleteMany({
    where: { id: countId, organizationId, status: { in: ["counting", "cancelled"] } },
  });
  // Aprovado entre a leitura e a exclusão.
  if (result.count === 0) throw new StockActionError("count_approved");
}

// ─── Leituras para as telas ──────────────────────────────────────────────

export type StockCountSummary = {
  id: string;
  status: "counting" | "approved" | "cancelled";
  referenceAt: string;
  supplierName: string | null;
  blind: boolean;
  lines: number;
  counted: number;
  divergences: number;
  divergenceValue: number;
};

export async function loadStockCounts(organizationId: string): Promise<StockCountSummary[]> {
  const counts = await prisma.stockCount.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      lines: {
        select: {
          countedQty: true,
          inTransitQty: true,
          expectedOwnQty: true,
          pendingShipmentQty: true,
          unitCost: true,
          adjustmentQty: true,
        },
      },
    },
  });
  return counts.map((c) => {
    let counted = 0;
    let divergences = 0;
    let value = 0;
    for (const l of c.lines) {
      // Aprovado: o ajuste gravado (pela hora da contagem). Aberto: a prévia pela abertura.
      const diff = c.status === "approved" ? l.adjustmentQty : countLineAdjustment(l);
      if (l.countedQty == null || diff == null) continue;
      counted += 1;
      if (diff !== 0) {
        divergences += 1;
        value += diff * Number(l.unitCost ?? 0);
      }
    }
    return {
      id: c.id,
      status: c.status,
      referenceAt: c.referenceAt.toISOString(),
      supplierName: c.supplierName,
      blind: c.blind,
      lines: c.lines.length,
      counted,
      divergences,
      divergenceValue: value,
    };
  });
}

/** Inventário em contagem (para o aviso nas telas do Estoque). */
export type OpenStockCount = { id: string; referenceAt: string; supplierName: string | null };

export async function loadOpenStockCounts(organizationId: string): Promise<OpenStockCount[]> {
  const counts = await prisma.stockCount.findMany({
    where: { organizationId, status: "counting" },
    orderBy: { referenceAt: "asc" },
    take: 10,
    select: { id: true, referenceAt: true, supplierName: true },
  });
  return counts.map((c) => ({ id: c.id, referenceAt: c.referenceAt.toISOString(), supplierName: c.supplierName }));
}

export type StockCountDetailLine = {
  stockItemId: string;
  position: number;
  title: string;
  sku: string | null;
  supplierName: string;
  expectedOwnQty: number;
  pendingShipmentQty: number;
  countedQty: number | null;
  /** Hora da contagem (primeira digitação); `null` sem contagem ou contada antes do campo existir. */
  countedAt: string | null;
  /** A caminho do Full: já saiu da prateleira, mas o ML ainda não recebeu. */
  inTransitQty: number | null;
  note: string | null;
  unitCost: number | null;
  adjustmentQty: number | null;
  /** Esperado no galpão na hora da contagem (gravado na aprovação). */
  expectedAtCountQty: number | null;
  /** Unidades vendidas do galpão desde a abertura (até a aprovação). */
  salesSinceOpening: number;
  /**
   * O produto teve venda ou lançamento no galpão desde a abertura: a
   * diferença pela abertura não vale, a aprovação acerta pela hora da contagem.
   */
  changedSinceOpening: boolean;
  /** Depósito Flex/Agência agora (lido do ML). */
  depositNow: number | null;
};

export type StockCountDetail = {
  id: string;
  status: "counting" | "approved" | "cancelled";
  referenceAt: string;
  approvedAt: string | null;
  supplierName: string | null;
  blind: boolean;
  lines: StockCountDetailLine[];
};

export async function loadStockCount(organizationId: string, countId: string): Promise<StockCountDetail | null> {
  const count = await prisma.stockCount.findFirst({
    where: { id: countId, organizationId },
    include: { lines: { orderBy: { position: "asc" } } },
  });
  if (!count) return null;
  const itemIds = count.lines.map((l) => l.stockItemId);
  const until = count.approvedAt ? { lte: count.approvedAt } : {};
  const [sales, others, positions] = await Promise.all([
    prisma.stockMovement.groupBy({
      by: ["stockItemId"],
      where: {
        organizationId,
        stockItemId: { in: itemIds },
        type: "sale",
        location: "own",
        occurredAt: { gt: count.referenceAt, ...until },
      },
      _sum: { quantity: true },
    }),
    prisma.stockMovement.groupBy({
      by: ["stockItemId"],
      where: {
        organizationId,
        stockItemId: { in: itemIds },
        location: "own",
        type: { notIn: ["sale", "sale_reversal"] },
        createdAt: { gt: count.referenceAt, ...until },
      },
      _count: { _all: true },
    }),
    prisma.stockItemMlPosition.findMany({
      where: { organizationId, stockItemId: { in: itemIds } },
      select: { stockItemId: true, depositQty: true, fetchedAt: true, error: true },
    }),
  ]);
  const salesById = new Map(sales.map((a) => [a.stockItemId, -(a._sum.quantity ?? 0)]));
  const othersById = new Map(others.map((a) => [a.stockItemId, a._count._all]));
  const depositById = new Map(
    positions.map((p) => [p.stockItemId, p.fetchedAt && !p.error ? p.depositQty : null]),
  );
  return {
    id: count.id,
    status: count.status,
    referenceAt: count.referenceAt.toISOString(),
    approvedAt: count.approvedAt?.toISOString() ?? null,
    supplierName: count.supplierName,
    blind: count.blind,
    lines: count.lines.map((l) => {
      const salesSinceOpening = salesById.get(l.stockItemId) ?? 0;
      return {
        stockItemId: l.stockItemId,
        position: l.position,
        title: l.title,
        sku: l.sku,
        supplierName: l.supplierName,
        expectedOwnQty: l.expectedOwnQty,
        pendingShipmentQty: l.pendingShipmentQty,
        countedQty: l.countedQty,
        countedAt: l.countedAt?.toISOString() ?? null,
        inTransitQty: l.inTransitQty,
        note: l.note,
        unitCost: l.unitCost == null ? null : Number(l.unitCost),
        adjustmentQty: l.adjustmentQty,
        expectedAtCountQty: l.expectedAtCountQty,
        salesSinceOpening,
        changedSinceOpening: salesSinceOpening > 0 || (othersById.get(l.stockItemId) ?? 0) > 0,
        depositNow: depositById.get(l.stockItemId) ?? null,
      };
    }),
  };
}
