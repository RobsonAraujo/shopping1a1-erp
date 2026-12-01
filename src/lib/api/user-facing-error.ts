/**
 * Erro esperado, com mensagem escrita para o usuário (português, sem detalhe
 * técnico): validação de domínio, conflito de estado. A rota devolve essa
 * mensagem com o `status` (4xx) e não registra no Bugsink, porque não é falha.
 * Qualquer outro erro vira código genérico + log (`routeErrorResponse`).
 *
 * Cada domínio estende com a própria classe (`FullShipmentValidationError`,
 * `DreReconciliationError`…), para quem chama poder distinguir pelo tipo.
 */
export class UserFacingError extends Error {
  readonly status: number;

  constructor(message: string, options: { status?: number; cause?: unknown } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "UserFacingError";
    this.status = options.status ?? 400;
  }
}
