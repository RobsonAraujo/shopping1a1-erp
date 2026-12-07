import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exchangeCodeForTokens, isMissingGrantError, MlOAuthError } from "../oauth";

// Corpo real do ML (Bugsink, 2026-12-07): o consentimento tinha acabado de ser
// dado, mas a revogação feita segundos antes apagou a autorização nova.
const MISSING_GRANT_BODY = JSON.stringify({
  error_description: "user has no grant for application",
  error: "unauthorized_client",
  status: 400,
  cause: ["unauthorized_client"],
});

async function withFetch<T>(response: Response, run: () => Promise<T>): Promise<T> {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => response;
  try {
    return await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

describe("exchangeCodeForTokens", () => {
  it("lança MlOAuthError com o código do ML e mantém o corpo na mensagem", async () => {
    await withFetch(new Response(MISSING_GRANT_BODY, { status: 400 }), () =>
      assert.rejects(
        () => exchangeCodeForTokens("TG-code"),
        (error: unknown) =>
          error instanceof MlOAuthError &&
          error.status === 400 &&
          error.oauthError === "unauthorized_client" &&
          error.message.includes("user has no grant for application"),
      ),
    );
  });

  it("aceita corpo não-JSON sem código", async () => {
    await withFetch(new Response("Bad Gateway", { status: 502 }), () =>
      assert.rejects(
        () => exchangeCodeForTokens("TG-code"),
        (error: unknown) =>
          error instanceof MlOAuthError && error.status === 502 && error.oauthError === undefined,
      ),
    );
  });
});

describe("isMissingGrantError", () => {
  it("reconhece a troca de código sem autorização (unauthorized_client)", () => {
    const error = new MlOAuthError("Token exchange failed", 400, "unauthorized_client");
    assert.equal(isMissingGrantError(error), true);
  });

  it("não confunde com código já usado/expirado (invalid_grant) nem com outros erros", () => {
    assert.equal(
      isMissingGrantError(new MlOAuthError("Token exchange failed", 400, "invalid_grant")),
      false,
    );
    assert.equal(isMissingGrantError(new Error("unauthorized_client")), false);
    assert.equal(isMissingGrantError(undefined), false);
  });
});
