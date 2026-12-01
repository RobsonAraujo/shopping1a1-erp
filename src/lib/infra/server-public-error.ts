import { NextResponse } from "next/server";
import { UserFacingError } from "@/lib/api/user-facing-error";
import { captureError } from "@/lib/infra/error-tracking";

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

/** Mensagem segura para JSON de API (502, etc.). */
export function apiErrorPayload(error: unknown, genericCode: string): { error: string } {
  if (isDev && error instanceof Error && error.message) {
    return { error: error.message };
  }
  return { error: genericCode };
}

/**
 * Resposta de erro padrão de um route handler, para usar no `catch`:
 * - `UserFacingError` (erro esperado do domínio): volta a mensagem dele com o
 *   status da classe (4xx), sem log — não é falha;
 * - qualquer outro: `logServerError` + código genérico (`apiErrorPayload`), sem
 *   vazar detalhe interno.
 */
export function routeErrorResponse(
  error: unknown,
  context: string,
  genericCode: string,
  status = 500,
): NextResponse {
  if (error instanceof UserFacingError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  logServerError(context, error);
  return NextResponse.json(apiErrorPayload(error, genericCode), { status });
}

/** Query string `error=` em redirects (OAuth, etc.). */
export function oauthRedirectErrorParam(error: unknown, genericCode: string): string {
  if (isDev && error instanceof Error && error.message) {
    return encodeURIComponent(error.message);
  }
  return genericCode;
}
