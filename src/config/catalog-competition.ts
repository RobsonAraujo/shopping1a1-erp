/** Competição de catálogo (status perdendo / dividindo / ganhando, gravado pelo cron). */
export const catalogCompetitionConfig: {
  /**
   * Pausa tudo que mostra esse status. O cron de catálogo parou em 2026-12 e o
   * status gravado ficou velho: com `true`, o Relatório de catálogo vira aviso,
   * e Ações do dia, Home, página do anúncio e Compras deixam de mostrar o
   * status (nada é apagado). Volta a `false` quando o cron for corrigido.
   */
  readonly paused: boolean;
} = {
  paused: true,
};
