import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { logServerError } from "@/lib/infra/server-public-error";
import { reauthorizeSession } from "@/lib/mercadolibre/account/reauthorize";
import {
  clearSessionCookies,
  setReauthAttemptCookie,
} from "@/lib/mercadolibre/account/session";

/** 303: o form faz POST e o navegador segue com GET (o signin só tem GET). */
const SEE_OTHER = 303;

/**
 * Botão "Reconectar Mercado Livre". POST de propósito: um link de outro site
 * não dispara (os cookies de sessão são `SameSite=Lax`).
 */
export async function POST(request: Request) {
  const result = await reauthorizeSession(await cookies());

  if (result.next === "home") {
    const home = NextResponse.redirect(new URL("/", request.url), SEE_OTHER);
    clearSessionCookies(home.cookies);
    return home;
  }

  const res = NextResponse.redirect(
    new URL("/api/auth/mercadolibre/signin", request.url),
    SEE_OTHER,
  );
  clearSessionCookies(res.cookies);
  if (result.revoked) {
    setReauthAttemptCookie(res.cookies);
  } else {
    // Sem revogar, o login segue normal (sem consentimento); o vendedor pode
    // remover o app na conta do ML e entrar de novo.
    logServerError(
      "mercadolibre/reauthorize",
      new Error(`ML grant revoke failed: status ${result.status}`),
    );
  }
  return res;
}
