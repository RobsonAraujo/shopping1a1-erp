import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reauthorizeSession } from "../reauthorize";
import { ML_COOKIE } from "../session";

function fakeCookieStore(values: Record<string, string>) {
  return {
    get(name: string) {
      const value = values[name];
      return value === undefined ? undefined : { value };
    },
  };
}

const SESSION = {
  [ML_COOKIE.access]: "access-token",
  [ML_COOKIE.userId]: "1701342332",
};

describe("reauthorizeSession", () => {
  it("sem sessão: volta para a página inicial e não chama o ML", async () => {
    let calls = 0;
    const result = await reauthorizeSession(fakeCookieStore({}), async () => {
      calls += 1;
      return { ok: true };
    });
    assert.deepEqual(result, { next: "home" });
    assert.equal(calls, 0);
  });

  it("sem o id do vendedor: também não chama o ML", async () => {
    let calls = 0;
    const result = await reauthorizeSession(
      fakeCookieStore({ [ML_COOKIE.access]: "access-token" }),
      async () => {
        calls += 1;
        return { ok: true };
      },
    );
    assert.deepEqual(result, { next: "home" });
    assert.equal(calls, 0);
  });

  it("revoga com o token e o id da sessão e manda ao consentimento", async () => {
    const seen: Array<[string, number]> = [];
    const result = await reauthorizeSession(fakeCookieStore(SESSION), async (token, id) => {
      seen.push([token, id]);
      return { ok: true };
    });
    assert.deepEqual(result, { next: "signin", revoked: true });
    assert.deepEqual(seen, [["access-token", 1701342332]]);
  });

  it("se o ML recusar a revogação, segue para o login e devolve o status", async () => {
    const result = await reauthorizeSession(fakeCookieStore(SESSION), async () => ({
      ok: false,
      status: 401,
    }));
    assert.deepEqual(result, { next: "signin", revoked: false, status: 401 });
  });
});
