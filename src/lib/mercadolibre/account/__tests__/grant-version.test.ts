import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decideGrantStep } from "../grant-version";

const CURRENT = 2;

describe("decideGrantStep", () => {
  it("login normal com a versão atual não pede consentimento", () => {
    assert.equal(
      decideGrantStep({ hasCredentials: true, storedVersion: CURRENT, currentVersion: CURRENT }),
      "continue",
    );
  });

  it("vendedor novo grava a versão atual (a primeira autorização já mostrou o consentimento)", () => {
    assert.equal(
      decideGrantStep({ hasCredentials: false, storedVersion: null, currentVersion: CURRENT }),
      "mark_current",
    );
  });

  it("autorização mais antiga que a versão atual pede o consentimento de novo", () => {
    assert.equal(
      decideGrantStep({ hasCredentials: true, storedVersion: CURRENT - 1, currentVersion: CURRENT }),
      "reauthorize",
    );
  });

  it("versão vazia (autorizou antes de a versão existir) pede o consentimento de novo", () => {
    assert.equal(
      decideGrantStep({ hasCredentials: true, storedVersion: null, currentVersion: CURRENT }),
      "reauthorize",
    );
  });

  it("depois que a revogação gravou a versão, o login seguinte só entra (sem loop)", () => {
    // A revogação grava a versão atual antes do consentimento: a volta dele
    // (ou um login horas depois) encontra a versão em dia.
    assert.equal(
      decideGrantStep({ hasCredentials: true, storedVersion: CURRENT, currentVersion: CURRENT }),
      "continue",
    );
  });
});
