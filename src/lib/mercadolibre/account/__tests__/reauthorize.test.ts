import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mercadoLibreConfig } from "@/config/mercadolibre";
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

function spyDeps(revokeResult: { ok: true } | { ok: false; status: number }) {
  const revoked: Array<[string, number]> = [];
  const marked: Array<[number, number]> = [];
  return {
    revoked,
    marked,
    deps: {
      revoke: async (token: string, id: number) => {
        revoked.push([token, id]);
        return revokeResult;
      },
      markVersion: async (id: number, version: number) => {
        marked.push([id, version]);
      },
    },
  };
}

describe("reauthorizeSession", () => {
  it("sem sessão: volta para a página inicial, não chama o ML nem grava nada", async () => {
    const spy = spyDeps({ ok: true });
    const result = await reauthorizeSession(fakeCookieStore({}), spy.deps);
    assert.deepEqual(result, { next: "home" });
    assert.equal(spy.revoked.length, 0);
    assert.equal(spy.marked.length, 0);
  });

  it("sem o id do vendedor: também não chama o ML", async () => {
    const spy = spyDeps({ ok: true });
    const result = await reauthorizeSession(
      fakeCookieStore({ [ML_COOKIE.access]: "access-token" }),
      spy.deps,
    );
    assert.deepEqual(result, { next: "home" });
    assert.equal(spy.revoked.length, 0);
  });

  it("revoga com o token e o id da sessão, grava a versão atual e manda ao consentimento", async () => {
    const spy = spyDeps({ ok: true });
    const result = await reauthorizeSession(fakeCookieStore(SESSION), spy.deps);
    assert.deepEqual(result, { next: "signin", revoked: true });
    assert.deepEqual(spy.revoked, [["access-token", 1701342332]]);
    assert.deepEqual(spy.marked, [[1701342332, mercadoLibreConfig.grantVersion]]);
  });

  it("se o ML recusar a revogação, não grava a versão e devolve o status", async () => {
    const spy = spyDeps({ ok: false, status: 401 });
    const result = await reauthorizeSession(fakeCookieStore(SESSION), spy.deps);
    assert.deepEqual(result, { next: "signin", revoked: false, status: 401 });
    assert.equal(spy.marked.length, 0);
  });
});
