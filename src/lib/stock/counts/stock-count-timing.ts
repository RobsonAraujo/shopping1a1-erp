import type { ShipmentDispatch } from "@/lib/stock/sync/stock-ml-read";

/**
 * Inventário: cada produto congela na hora em que a contagem dele é digitada
 * (lógica pura, sem banco nem ML).
 *
 * O contado é o que estava na prateleira naquela hora. Então o esperado é:
 *
 *   esperado = Total no galpão na hora da contagem + a enviar naquela hora
 *
 * - **Total no galpão na hora T:** o saldo de agora menos as movimentações do
 *   galpão (`own`) que vieram depois de T. Venda e estorno contam pela hora do
 *   pedido no ML (`occurredAt`), que não depende do atraso da sincronização; o
 *   resto conta pela hora em que foi lançado (`createdAt`), porque a data
 *   digitada numa entrada ou saída pode ser retroativa.
 * - **A enviar na hora T:** vendas do galpão até T, ainda não estornadas, cujo
 *   envio não tinha saído em T. Elas já baixaram o saldo, mas a unidade
 *   continuava na prateleira (inclusive embalada esperando a coleta).
 *
 * `ajuste = contado (+ a caminho do Full) − esperado`, aplicado sobre o saldo
 * de agora. Assim a venda que saiu antes da contagem não desconta de novo, e a
 * que sai depois baixa normalmente.
 */

const DAY_MS = 86_400_000;

/** Vendas mais antigas que isto já saíram (mesma janela do "a enviar" da criação). */
export const PENDING_LOOKBACK_DAYS = 15;

/** Status de envio que ainda não saiu do vendedor: a unidade continua na prateleira. */
export const NOT_DISPATCHED_STATUSES: ReadonlySet<string> = new Set(["pending", "handling", "ready_to_ship"]);

/** Movimentação do galpão (`location = own`) de um item, com o que o inventário precisa. */
export type TimingMovement = {
  type: string;
  /** Unidades com sinal: + entra, − sai. */
  quantity: number;
  occurredAt: Date;
  createdAt: Date;
  sourceId: string;
  sourceLineKey: string;
  shipmentId: string | null;
};

export type CountTiming = {
  /** Total no galpão na hora da contagem. */
  ownAtCount: number;
  /** Vendido e ainda na prateleira na hora da contagem. */
  pendingAtCount: number;
  expectedAtCount: number;
  adjustment: number;
  /** Unidades vendidas do galpão entre a abertura do inventário e a contagem do produto. */
  salesBeforeCount: number;
  /** Unidades vendidas do galpão depois da contagem (baixam normalmente). */
  salesAfterCount: number;
  /** Entradas, saídas e ajustes lançados depois da contagem: conferir se a mercadoria já estava na prateleira. */
  otherMovementsAfterCount: number;
};

/** Hora em que a movimentação passa a valer para o inventário. */
export function movementEffectiveAt(m: Pick<TimingMovement, "type" | "occurredAt" | "createdAt">): Date {
  return m.type === "sale" || m.type === "sale_reversal" ? m.occurredAt : m.createdAt;
}

/**
 * A unidade vendida ainda estava na prateleira na hora `at`?
 * - Com hora de saída: estava, se saiu depois de `at`.
 * - Sem hora de saída: estava, se o envio ainda não saiu ou foi cancelado
 *   antes de sair (a unidade nunca deixou o galpão).
 * - Sem leitura do envio: conta como saída (o ajuste fica conservador, como
 *   na criação do inventário).
 */
export function wasOnShelfAt(dispatch: ShipmentDispatch | undefined, at: Date): boolean {
  if (!dispatch) return false;
  if (dispatch.shippedAt) return dispatch.shippedAt.getTime() > at.getTime();
  return dispatch.status != null && (NOT_DISPATCHED_STATUSES.has(dispatch.status) || dispatch.status === "cancelled");
}

function saleKey(m: Pick<TimingMovement, "sourceId" | "sourceLineKey">): string {
  return `${m.sourceId}|${m.sourceLineKey}`;
}

/**
 * Vendas do galpão até `at` cujas unidades ainda estavam na prateleira
 * (envio não tinha saído). `movements` são as do item.
 */
export function pendingUnitsAt(
  movements: TimingMovement[],
  dispatch: ReadonlyMap<string, ShipmentDispatch>,
  at: Date,
): number {
  const t = at.getTime();
  const reversedAt = new Map<string, number>();
  for (const m of movements) {
    if (m.type === "sale_reversal") reversedAt.set(saleKey(m), movementEffectiveAt(m).getTime());
  }
  const since = t - PENDING_LOOKBACK_DAYS * DAY_MS;
  let pending = 0;
  for (const m of movements) {
    if (m.type !== "sale" || !m.shipmentId) continue;
    const soldAt = m.occurredAt.getTime();
    if (soldAt > t || soldAt < since) continue;
    const reversal = reversedAt.get(saleKey(m));
    if (reversal != null && reversal <= t) continue;
    if (wasOnShelfAt(dispatch.get(m.shipmentId), at)) pending += -m.quantity;
  }
  return pending;
}

export function computeCountTiming(input: {
  countedQty: number;
  /** A caminho do Full: já saiu da prateleira, mas o ML ainda não recebeu (continua no Total no galpão). */
  inTransitQty?: number | null;
  countedAt: Date;
  /** Abertura do inventário (só para separar as vendas "antes da contagem"). */
  openedAt: Date;
  /** Total no galpão agora. */
  ownNow: number;
  movements: TimingMovement[];
  dispatch: ReadonlyMap<string, ShipmentDispatch>;
}): CountTiming {
  const t = input.countedAt.getTime();
  const opened = input.openedAt.getTime();
  let afterCount = 0;
  let salesBeforeCount = 0;
  let salesAfterCount = 0;
  let otherMovementsAfterCount = 0;
  for (const m of input.movements) {
    const at = movementEffectiveAt(m).getTime();
    if (at > t) {
      afterCount += m.quantity;
      if (m.type === "sale") salesAfterCount += -m.quantity;
      else if (m.type !== "sale_reversal") otherMovementsAfterCount += 1;
    } else if (m.type === "sale" && at > opened) {
      salesBeforeCount += -m.quantity;
    }
  }
  const ownAtCount = input.ownNow - afterCount;
  const pendingAtCount = pendingUnitsAt(input.movements, input.dispatch, input.countedAt);
  const expectedAtCount = ownAtCount + pendingAtCount;
  return {
    ownAtCount,
    pendingAtCount,
    expectedAtCount,
    adjustment: input.countedQty + Math.max(0, input.inTransitQty ?? 0) - expectedAtCount,
    salesBeforeCount,
    salesAfterCount,
    otherMovementsAfterCount,
  };
}

/**
 * Hora da contagem de uma linha: a primeira digitação. Corrigir o número
 * mantém a hora; apagar zera (digitar de novo marca a hora nova, "recontei").
 * Linha contada antes do campo existir fica sem hora (vale a abertura).
 */
export function nextCountedAt(
  previous: { countedQty: number | null; countedAt: Date | null },
  nextQty: number | null,
  now: Date,
): Date | null {
  if (nextQty == null) return null;
  if (previous.countedQty == null) return now;
  return previous.countedAt;
}
