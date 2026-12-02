/**
 * O que a tela e a folha mostram de cada linha do inventário (lógica pura,
 * sem banco: pode ir para o navegador).
 */

/**
 * Diferença pela conta da abertura: (contado + a caminho do Full) − (Total no
 * galpão + a enviar na abertura). Vale enquanto o produto não teve venda nem
 * lançamento no galpão depois da abertura; a aprovação acerta pela hora da
 * contagem (`stock-count-timing.ts`). Não contado = sem diferença.
 */
export function countLineAdjustment(line: {
  countedQty: number | null;
  inTransitQty?: number | null;
  expectedOwnQty: number;
  pendingShipmentQty: number;
}): number | null {
  if (line.countedQty == null) return null;
  return line.countedQty + Math.max(0, line.inTransitQty ?? 0) - (line.expectedOwnQty + line.pendingShipmentQty);
}

export type CountLineView = {
  /** Esperado no galpão: na abertura (contagem aberta) ou na hora da contagem (aprovado). */
  expected: number;
  /** Diferença; `null` sem contagem, ou quando só a aprovação sabe. */
  diff: number | null;
  /** Teve venda ou lançamento no galpão desde a abertura: a diferença sai na aprovação, pela hora da contagem. */
  settlesAtApproval: boolean;
};

export function countLineView(line: {
  status: "counting" | "approved" | "cancelled";
  countedQty: number | null;
  inTransitQty?: number | null;
  expectedOwnQty: number;
  pendingShipmentQty: number;
  adjustmentQty: number | null;
  expectedAtCountQty: number | null;
  changedSinceOpening: boolean;
}): CountLineView {
  const atOpening = line.expectedOwnQty + line.pendingShipmentQty;
  if (line.status === "approved" && line.adjustmentQty != null) {
    // Aprovado antes da hora da contagem existir: esperado = o da abertura.
    return { expected: line.expectedAtCountQty ?? atOpening, diff: line.adjustmentQty, settlesAtApproval: false };
  }
  if (line.countedQty == null) return { expected: atOpening, diff: null, settlesAtApproval: false };
  if (line.status === "counting" && line.changedSinceOpening) {
    return { expected: atOpening, diff: null, settlesAtApproval: true };
  }
  return { expected: atOpening, diff: countLineAdjustment(line), settlesAtApproval: false };
}
