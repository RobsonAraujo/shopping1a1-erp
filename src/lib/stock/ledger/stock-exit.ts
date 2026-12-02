/**
 * Saída de estoque registrada por vocês (lógica pura, usada pelo servidor e
 * pela tela): perda, avaria, brinde… A mercadoria sai do estoque de vez e
 * consome o lote (PEPS).
 *
 * Envio ao Full não se registra mais (dez/2026): quando o Mercado Livre
 * recebe, a conta do Full tira do galpão sozinha ("Entrou no Full",
 * `stock-full-account.ts`). As saídas "Envio ao Full" registradas antes
 * continuam no extrato como histórico.
 */

export const EXIT_REASONS = {
  perda: "Perda ou extravio",
  avaria: "Avaria",
  brinde: "Brinde ou amostra",
  uso_interno: "Uso interno",
  devolucao_fornecedor: "Devolução ao fornecedor",
  outro: "Outro",
} as const;

export type ExitReason = keyof typeof EXIT_REASONS;

export const EXIT_REASON_OPTIONS = (Object.keys(EXIT_REASONS) as ExitReason[]).map((value) => ({
  value,
  label: EXIT_REASONS[value],
}));

export function isExitReason(value: string): value is ExitReason {
  return value in EXIT_REASONS;
}

export type ExitLine = { stockItemId: string; quantity: number };

export type ExitMovementDraft = {
  stockItemId: string;
  type: "manual_out";
  quantity: number;
  sourceLineKey: string;
  reason: string;
};

/** Uma movimentação por linha (o mesmo produto pode aparecer mais de uma vez). */
export function planStockExit(reason: ExitReason, lines: ExitLine[]): ExitMovementDraft[] {
  return lines
    .filter((line) => Number.isInteger(line.quantity) && line.quantity > 0)
    .map((line, index) => ({
      stockItemId: line.stockItemId,
      type: "manual_out" as const,
      quantity: -line.quantity,
      sourceLineKey: `${index}:${line.stockItemId}`,
      reason: EXIT_REASONS[reason],
    }));
}
