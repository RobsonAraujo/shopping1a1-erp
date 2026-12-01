import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { config, proxy } from "../proxy";

function request(path: string, cookies: Record<string, string> = {}) {
  const cookie = Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    headers: cookie ? { cookie } : {},
  });
}

const inSeconds = (seconds: number) => String(Date.now() + seconds * 1000);

describe("proteção do /dashboard", () => {
  it("sem sessão, redireciona para a home", () => {
    const res = proxy(request("/dashboard/dre"));
    assert.equal(res.status, 307);
    assert.equal(res.headers.get("location"), "http://localhost:3000/");
  });

  it("só com o refresh token, renova a sessão e volta para a página pedida", () => {
    const res = proxy(request("/dashboard/dre?year=2026", { ml_refresh_token: "r" }));
    const location = new URL(res.headers.get("location") ?? "");
    assert.equal(res.status, 307);
    assert.equal(location.pathname, "/api/auth/mercadolibre/refresh");
    assert.equal(location.searchParams.get("next"), "/dashboard/dre?year=2026");
  });

  it("access token vencendo em menos de 60 s também renova, preservando a query", () => {
    const res = proxy(
      request("/dashboard/acoes?grupo=margem", {
        ml_access_token: "a",
        ml_refresh_token: "r",
        ml_expires_at: inSeconds(30),
      }),
    );
    const location = new URL(res.headers.get("location") ?? "");
    assert.equal(location.pathname, "/api/auth/mercadolibre/refresh");
    assert.equal(location.searchParams.get("next"), "/dashboard/acoes?grupo=margem");
  });

  it("access token válido segue para a página", () => {
    const res = proxy(
      request("/dashboard", {
        ml_access_token: "a",
        ml_refresh_token: "r",
        ml_expires_at: inSeconds(3600),
      }),
    );
    assert.equal(res.headers.get("x-middleware-next"), "1");
    assert.equal(res.headers.get("location"), null);
  });

  it("access token sem refresh token segue (não há como renovar)", () => {
    const res = proxy(
      request("/dashboard", { ml_access_token: "a", ml_expires_at: inSeconds(10) }),
    );
    assert.equal(res.headers.get("x-middleware-next"), "1");
  });

  it("vale só para o /dashboard", () => {
    assert.deepEqual(config.matcher, ["/dashboard/:path*"]);
  });
});
