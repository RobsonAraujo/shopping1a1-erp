import { captureError } from "@/lib/infra/error-tracking";
import { isMlPermissionDeniedError } from "@/lib/mercadolibre/fetch-with-retry";

/**
 * Evita vazar detalhes de erros internos / respostas de APIs para o cliente em produção.
 * Em desenvolvimento, a mensagem ajuda a depurar no log do servidor — o cliente
 * ainda passa por {@link formatApiErrorMessage}.
 */
const isDev = process.env.NODE_ENV === "development";

export function logServerError(context: string, error: unknown): void {
  console.error(`[${context}]`, error);
  captureError(error, { context });
}

/** Mensagem amigável para páginas server-rendered; o detalhe fica só no log. */
export function publicPageLoadMessage(
  context: string,
  error: unknown,
  fallback: string,
): string {
  logServerError(context, error);
  return fallback;
}

/**
 * Código para o client quando o ML negou a chamada por permissão: a tela pede
 * para reconectar o Mercado Livre em vez de um erro genérico.
 */
export const ML_REAUTHORIZE_ERROR_CODE = "ml_reauthorize";

/** Mensagem segura para JSON de API (502, etc.). */
export function apiErrorPayload(error: unknown, genericCode: string): { error: string } {
  // Antes do modo dev: é um código (não detalhe), vale também em produção.
  if (isMlPermissionDeniedError(error)) {
    return { error: ML_REAUTHORIZE_ERROR_CODE };
  }
  if (isDev && error instanceof Error && error.message) {
    return { error: error.message };
  }
  return { error: genericCode };
}

/** Query string `error=` em redirects (OAuth, etc.). */
export function oauthRedirectErrorParam(error: unknown, genericCode: string): string {
  if (isDev && error instanceof Error && error.message) {
    return encodeURIComponent(error.message);
  }
  return genericCode;
}
