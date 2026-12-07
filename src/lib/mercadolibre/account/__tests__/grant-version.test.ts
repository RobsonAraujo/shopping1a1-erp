import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decideGrantStep } from "../grant-version";

const CURRENT = 2;

describe("decideGrantStep", () => {
  it("login normal com a versão atual não pede consentimento", () => {
    assert.equal(
      decideGrantStep({
        hasCredentials: true,
        storedVersion: CURRENT,
        reauthAttempted: false,
        currentVersion: CURRENT,
      }),
      "continue",
    );
  });

  it("vendedor novo grava a versão atual (a primeira autorização já mostrou o consentimento)", () => {
    assert.equal(
      decideGrantStep({
        hasCredentials: false,
        storedVersion: null,
        reauthAttempted: false,
        currentVersion: CURRENT,
      }),
      "mark_current",
    );
  });

  it("autorização mais antiga que a versão atual pede o consentimento de novo", () => {
    assert.equal(
      decideGrantStep({
        hasCredentials: true,
        storedVersion: CURRENT - 1,
        reauthAttempted: false,
        currentVersion: CURRENT,
      }),
      "reauthorize",
    );
  });

  it("versão vazia (autorizou antes de a versão existir) pede o consentimento de novo", () => {
    assert.equal(
      decideGrantStep({
        hasCredentials: true,
        storedVersion: null,
        reauthAttempted: false,
        currentVersion: CURRENT,
      }),
      "reauthorize",
    );
  });

  it("na volta do consentimento que a Maipo pediu, grava a versão e não pede de novo (sem loop)", () => {
    assert.equal(
      decideGrantStep({
        hasCredentials: true,
        storedVersion: null,
        reauthAttempted: true,
        currentVersion: CURRENT,
      }),
      "mark_current",
    );
  });
});
