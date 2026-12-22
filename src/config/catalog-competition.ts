/** Competição de catálogo (status ganhando / dividindo / perdendo). */
export const catalogCompetitionConfig: {
  /**
   * Relatório de catálogo ligado? Desligado desde 2026-12: o cron que o
   * alimentava lia todo anúncio de catálogo de hora em hora e não escalava.
   * Com `false`, o item some da nav, as páginas avisam que está desativado, as
   * APIs do relatório respondem 404 e o cron responde sem chamar o ML. O status
   * das Ações do dia não depende disto: é lido no "Atualizar". Religar:
   * `docs/plans/catalog-report-religar.md`.
   */
  readonly reportEnabled: boolean;
  /** Leituras de `price_to_win` em voo ao mesmo tempo, numa rodada. */
  readonly readConcurrency: number;
} = {
  reportEnabled: false,
  readConcurrency: 4,
};
