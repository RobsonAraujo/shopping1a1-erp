/**
 * Parâmetros para projeção de estoque e datas de reposição no painel.
 * Valores editáveis aqui; a UI usa estes números nos cálculos.
 */
export const stockPlanningConfig = {
  /**
   * Quantidade de dias (retroativos a partir de hoje) usada para calcular a
   * média diária de vendas: soma das unidades vendidas nesse intervalo ÷ este
   * número de dias. Ex.: 7 = basear a média nos últimos 7 dias.
   */
  salesAverageWindowDays: 14,

  /**
   * Prazo em dias entre o início do processo de reposição (busca, compra,
   * envio) e o momento em que o estoque novo fica disponível para venda.
   * Usado na coluna “A busca para agendamento precisa iniciar em”: essa data
   * fica esse número de dias antes do esgotamento previsto.
   */
  leadTimeDays: 14,

  /**
   * Quantos dias antes do esgotamento previsto o novo estoque deve já estar
   * ativo no anúncio (coluna “O novo estoque precisa entrar ativo em”).
   */
  activeStockBufferDays: 1,

  /**
   * Qual data do pedido delimita a janela em `/orders/search`:
   * - `date_closed`: pedido pago/confirmado (costuma bater melhor com “vendas”
   *   no painel do Mercado Livre).
   * - `date_created`: criação do pedido.
   */
  salesWindowDateField: "date_closed" as const,
} as const;

export type StockPlanningConfig = typeof stockPlanningConfig;

/**
 * Mesmo formato de `StockPlanningConfig`, mas com tipos "largos" (`number`
 * em vez de literais). Usar como tipo de parâmetro em funções que recebem
 * valores carregados em runtime (config da organização em
 * `src/lib/configuracoes/operational-settings.ts`) — o objeto estático acima continua
 * sendo aceito normalmente, por ser um subtipo.
 */
export type StockPlanningValues = {
  salesAverageWindowDays: number;
  leadTimeDays: number;
  activeStockBufferDays: number;
  salesWindowDateField: StockPlanningConfig["salesWindowDateField"];
};
