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
   *
   * 3: o link de login parou de mandar `scope` (as autorizações das versões
   * anteriores saíram sem as permissões funcionais).
   */
  grantVersion: 3,
  /**
   * Janela em que um login conta como "já tentamos de novo" depois de o ML
   * dizer que a autorização não existe na troca do código. A revogação do ML
   * termina com atraso e pode apagar a autorização recém-dada; a segunda volta
   * ao consentimento resolve, uma terceira não ajuda.
   */
  grantRetryMaxAgeSeconds: 5 * 60,
} as const;
