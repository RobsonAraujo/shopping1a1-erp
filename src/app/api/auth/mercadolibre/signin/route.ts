import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { buildAuthorizationUrl } from "@/lib/mercadolibre/account/oauth";
import {
  logServerError,
  oauthRedirectErrorParam,
} from "@/lib/infra/server-public-error";
import { setOAuthStateCookie } from "@/lib/mercadolibre/account/session";

export async function GET(request: Request) {
  try {
    const state = randomBytes(24).toString("hex");
    const url = buildAuthorizationUrl(state);
    const res = NextResponse.redirect(url);
    setOAuthStateCookie(res.cookies, state);
    return res;
  } catch (e) {
    logServerError("mercadolibre/signin", e);
    const code = oauthRedirectErrorParam(e, "oauth_config");
    return NextResponse.redirect(
      new URL(`/?error=${code}`, request.url),
    );
  }
}
