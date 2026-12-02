/** Regras da página Curva A (Análises). */
export const curvaAConfig = {
  /** Os produtos mais vendidos que, somados, fazem esta % do faturamento. */
  revenueSharePercent: 80,
  /** Dias fechados do período, terminando ontem. O período anterior tem o mesmo tamanho. */
  periodDays: 30,
  /** Tamanho (dias) de cada ponto da curva de vendas do produto. */
  trendBucketDays: 5,
  /** Quantos dias de venda o "dinheiro para guardar" cobre. */
  reserveDays: 30,
  /** Máximo de produtos gravados e mostrados (a tela diz quantos ficaram de fora). */
  maxProducts: 100,
  /** Máximo de produtos em "Saíram da curva A". */
  maxLeft: 5,
  /** Uma leitura mais velha que isto morreu no meio: libera a trava (`maxDuration` da rota é 300 s). */
  refreshStaleMs: 5 * 60_000,
} as const;
