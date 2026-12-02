/**
 * A conta do Full (lógica pura): quanto entrou no Full vindo do galpão.
 *
 * O ML não avisa "chegou o envio X" (conferido em dez/2026: nenhuma operação
 * do Full cita os envios do vendedor; a mercadoria entra como centenas de
 * transferências entre os armazéns do ML, misturadas com as internas). O que
 * dá para confiar é o total do Full que o ML mostra. A cada leitura:
 *
 *   subida sem explicação = (Full agora − Full da última conta)
 *                         − (o que as movimentações explicam no período)
 *
 * Explicam o Full (`fullExplainedEffect`): venda Full (−), venda Full
 * estornada (+), "Voltou do Full" (−: saiu do Full) e envio ao Full registrado
 * à mão (+: histórico). A subida que sobra só pode ter vindo do galpão.
 *
 * - **Queda sem explicação** (perda do ML, retirada ainda não registrada,
 *   venda que a sincronização ainda não leu) nunca baixa o galpão: vira um
 *   déficit que absorve as próximas subidas. Assim a venda lida com atraso não
 *   vira entrada falsa, e a retirada registrada depois só zera o déficit.
 * - **Subida maior que o déficit:** a diferença é a entrada no Full.
 */

/** Quanto uma movimentação muda o total do Full esperado (sem entrada vinda do galpão). */
export function fullExplainedEffect(m: {
  type: string;
  location: string;
  quantity: number;
  sourceLineKey: string;
}): number {
  if (m.location === "full" && (m.type === "sale" || m.type === "sale_reversal")) {
    // Venda de kit baixa os componentes, mas quem sai do Full é o anúncio do kit.
    return m.sourceLineKey.includes("#") ? 0 : m.quantity;
  }
  // Voltou do Full (+ no galpão) saiu do Full; envio registrado à mão (− no galpão) vai entrar no Full.
  if (m.location === "own" && (m.type === "full_return" || m.type === "full_transfer")) return -m.quantity;
  return 0;
}

export type FullAccountState = {
  /** Total do Full na última conta. */
  accountedQty: number;
  /** Soma de `fullExplainedEffect` de todas as movimentações do item, na última conta. */
  accountedSales: number;
  /** Queda sem explicação ainda não compensada. */
  deficit: number;
};

export type FullAccountStep = {
  /** Unidades que chegaram do galpão desde a última conta (baixam o Total no galpão). */
  arrived: number;
  /** Subida (+) ou queda (−) sem explicação nesta leitura, antes do déficit. */
  unexplained: number;
  next: FullAccountState;
};

/**
 * Uma leitura do Full na conta. Sem conta anterior, só guarda a base (nada
 * do que veio antes vira entrada).
 */
export function stepFullAccount(input: {
  previous: FullAccountState | null;
  /** Total do Full lido agora. */
  totalNow: number;
  /** Soma de `fullExplainedEffect` de todas as movimentações do item agora. */
  explainedNow: number;
}): FullAccountStep {
  const { previous, totalNow, explainedNow } = input;
  if (!previous) {
    return { arrived: 0, unexplained: 0, next: { accountedQty: totalNow, accountedSales: explainedNow, deficit: 0 } };
  }
  const unexplained = totalNow - previous.accountedQty - (explainedNow - previous.accountedSales);
  if (unexplained <= 0) {
    return {
      arrived: 0,
      unexplained,
      next: { accountedQty: totalNow, accountedSales: explainedNow, deficit: previous.deficit - unexplained },
    };
  }
  return {
    arrived: Math.max(0, unexplained - previous.deficit),
    unexplained,
    next: { accountedQty: totalNow, accountedSales: explainedNow, deficit: Math.max(0, previous.deficit - unexplained) },
  };
}

/**
 * A leitura do meio, pelo total. Protege a conta de uma réplica do ML que
 * devolveu um número fora (vimos 174 e 183 no mesmo minuto, nov/2026).
 */
export function medianByTotal<T>(reads: T[], total: (read: T) => number): T {
  if (reads.length === 0) throw new Error("medianByTotal: sem leituras");
  const sorted = [...reads].sort((a, b) => total(a) - total(b));
  return sorted[Math.floor((sorted.length - 1) / 2)];
}
