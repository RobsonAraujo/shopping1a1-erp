/** Regras da conexão com o app do Mercado Livre. */
export const mercadoLibreConfig = {
  /**
   * Versão da autorização que o vendedor deu ao app no ML. Quem autorizou numa
   * versão menor passa pela tela de consentimento de novo no próximo login,
   * uma vez só.
   *
   * Suba (+1) quando trocar o app (Client ID novo) ou ativar uma permissão
   * funcional nova no DevCenter: o ML reaproveita a autorização antiga sem
   * mostrar o consentimento, e o token fica sem a permissão nova (403
   * PolicyAgent). Não suba ao renovar o Client Secret: o secret não muda o que
   * o vendedor autorizou.
   */
  grantVersion: 1,
  /** Janela em que um login conta como "já pedimos o consentimento de novo" (evita loop). */
  reauthAttemptMaxAgeSeconds: 10 * 60,
} as const;
