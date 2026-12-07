import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { mercadoLibreConfig } from "@/config/mercadolibre";
import {
  exchangeCodeForTokens,
  revokeAppAuthorization,
} from "@/lib/mercadolibre/account/oauth";
import { fetchMe } from "@/lib/mercadolibre/api";
import {
  logServerError,
  oauthRedirectErrorParam,
} from "@/lib/infra/server-public-error";
import { decideGrantStep } from "@/lib/mercadolibre/account/grant-version";
import {
  markSellerGrantVersion,
  readSellerGrant,
  upsertSellerCredentials,
  type PersistSellerCredentialsFailure,
} from "@/lib/mercadolibre/account/persist-seller-tokens";
import {
  clearOAuthStateCookie,
  clearReauthAttemptCookie,
  clearSessionCookies,
  mergeTokensWithExistingRefresh,
  readOAuthState,
  readReauthAttempt,
  setReauthAttemptCookie,
  setSessionCookies,
} from "@/lib/mercadolibre/account/session";
import { ensureOrganizationForMlSeller } from "@/lib/organizations/ensure-organization";

/**
 * Sem credencial gravada o vendedor até navega (os cookies de sessão bastam pro
 * browser), mas cron de catálogo e snapshot de inventário não conseguem token e
 * falham só pra ele — conta meio quebrada, difícil de diagnosticar depois.
 * Melhor recusar o login com um código próprio.
 *
 * Única exceção: fora de produção o ambiente roda sem `ENCRYPTION_KEY`.
 */
function credentialFailureBlocksLogin(
  reason: PersistSellerCredentialsFailure,
): boolean {
  if (reason === "encryption_key_missing") {
    return process.env.NODE_ENV === "production";
  }
  return true;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const oauthError = request.nextUrl.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      new URL(
        `/?error=${encodeURIComponent(oauthError)}`,
        request.url,
      ),
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      new URL("/?error=missing_code_or_state", request.url),
    );
  }

  const cookieStore = await cookies();
  const expected = readOAuthState(cookieStore);
  if (!expected || expected !== state) {
    return NextResponse.redirect(
      new URL("/?error=invalid_state", request.url),
    );
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    const tokensForSession = mergeTokensWithExistingRefresh(tokens, cookieStore);
    const me = await fetchMe(tokensForSession.access_token);

    // Lido antes do upsert: depois dele, todo vendedor já "tem credencial".
    const grant = await readSellerGrant(me.id);
    const persisted = await upsertSellerCredentials(me.id, tokensForSession);
    if (!persisted.ok && credentialFailureBlocksLogin(persisted.reason)) {
      const failed = NextResponse.redirect(
        new URL(`/?error=credentials_not_persisted`, request.url),
      );
      clearOAuthStateCookie(failed.cookies);
      return failed;
    }

    await ensureOrganizationForMlSeller(me.id, {
      email: me.email,
      nickname: me.nickname,
    });

    const step = grant
      ? decideGrantStep({
          ...grant,
          reauthAttempted: readReauthAttempt(cookieStore),
          currentVersion: mercadoLibreConfig.grantVersion,
        })
      : "continue";

    if (step === "reauthorize") {
      const revoked = await revokeAppAuthorization(tokensForSession.access_token, me.id);
      if (revoked.ok) {
        // Sem cookies de sessão: o token acabou de ser revogado. O signin leva
        // ao consentimento, e a volta dele grava a versão atual.
        const reauth = NextResponse.redirect(
          new URL("/api/auth/mercadolibre/signin", request.url),
        );
        clearOAuthStateCookie(reauth.cookies);
        clearSessionCookies(reauth.cookies);
        setReauthAttemptCookie(reauth.cookies);
        return reauth;
      }
      // Sem revogar, o consentimento não apareceria: entra assim mesmo e o
      // próximo login tenta de novo.
      logServerError(
        "mercadolibre/callback revoke",
        new Error(`ML grant revoke failed for mlUserId=${me.id}: status ${revoked.status}`),
      );
    }
    if (step === "mark_current") {
      await markSellerGrantVersion(me.id, mercadoLibreConfig.grantVersion);
    }

    const res = NextResponse.redirect(new URL("/dashboard", request.url));
    clearOAuthStateCookie(res.cookies);
    clearReauthAttemptCookie(res.cookies);
    setSessionCookies(res.cookies, tokensForSession, me.id);
    return res;
  } catch (e) {
    logServerError("mercadolibre/callback", e);
    const code = oauthRedirectErrorParam(e, "oauth_failed");
    return NextResponse.redirect(
      new URL(`/?error=${code}`, request.url),
    );
  }
}
