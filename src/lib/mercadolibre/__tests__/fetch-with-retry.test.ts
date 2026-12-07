import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fetchWithRetry,
  isMlPermissionDeniedError,
  isRetryableMlStatus,
  ML_POLICY_DENIED_CODE,
  MlApiFetchError,
} from "../fetch-with-retry";

// Corpo real do ML (2026-12-07) quando o token não tem a permissão funcional.
const POLICY_DENIED_BODY = {
  status: 403,
  blocked_by: "PolicyAgent",
  code: "PA_UNAUTHORIZED_RESULT_FROM_POLICIES",
  message: "At least one policy returned UNAUTHORIZED.",
};

describe("isRetryableMlStatus", () => {
  it("retries 429 and 5xx", () => {
    assert.equal(isRetryableMlStatus(429), true);
    assert.equal(isRetryableMlStatus(500), true);
    assert.equal(isRetryableMlStatus(503), true);
  });

  it("does not retry 4xx except 429", () => {
    assert.equal(isRetryableMlStatus(401), false);
    assert.equal(isRetryableMlStatus(404), false);
  });
});

describe("fetchWithRetry", () => {
  it("retries 429 and succeeds on later attempt", async () => {
    const originalFetch = globalThis.fetch;
    let calls = 0;

    globalThis.fetch = async () => {
      calls += 1;
      if (calls < 2) {
        return new Response(null, { status: 429 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    try {
      const res = await fetchWithRetry("https://example.test", {
        cache: "no-store",
      });
      assert.equal(res.ok, true);
      assert.equal(calls, 2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("throws MlApiFetchError after retries are exhausted", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(null, { status: 429 });

    try {
      await assert.rejects(
        () =>
          fetchWithRetry(
            "https://example.test/rate-limited",
            { cache: "no-store" },
            { maxAttempts: 2, backoffMs: [0] },
          ),
        (error: unknown) => {
          assert.ok(error instanceof MlApiFetchError);
          assert.equal(error.status, 429);
          assert.match(error.url, /rate-limited/);
          return true;
        },
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("does not retry non-retryable 401", async () => {
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response(null, { status: 401 });
    };

    try {
      await assert.rejects(
        () => fetchWithRetry("https://example.test", { cache: "no-store" }),
        MlApiFetchError,
      );
      assert.equal(calls, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("keeps the ML error code of a 403 without retrying", async () => {
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify(POLICY_DENIED_BODY), { status: 403 });
    };

    try {
      await assert.rejects(
        () => fetchWithRetry("https://example.test", { cache: "no-store" }),
        (error: unknown) =>
          error instanceof MlApiFetchError &&
          error.status === 403 &&
          error.mlCode === ML_POLICY_DENIED_CODE,
      );
      assert.equal(calls, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("isMlPermissionDeniedError", () => {
  it("recognizes a 403 MlApiFetchError with the PolicyAgent code", () => {
    const error = new MlApiFetchError("403", 403, "https://x", ML_POLICY_DENIED_CODE);
    assert.equal(isMlPermissionDeniedError(error), true);
  });

  it("recognizes a plain fetch error that carries the ML body in the message", () => {
    const error = new Error(`items/search failed: 403 ${JSON.stringify(POLICY_DENIED_BODY)}`);
    assert.equal(isMlPermissionDeniedError(error), true);
  });

  it("follows the cause chain of a wrapped error", () => {
    const inner = new MlApiFetchError("403", 403, "https://x", ML_POLICY_DENIED_CODE);
    const outer = new Error("sync failed", { cause: inner });
    assert.equal(isMlPermissionDeniedError(outer), true);
  });

  it("ignores other 403s, 404, 429 and non-errors", () => {
    assert.equal(
      isMlPermissionDeniedError(new MlApiFetchError("403", 403, "https://x", "FORBIDDEN")),
      false,
    );
    assert.equal(isMlPermissionDeniedError(new MlApiFetchError("404", 404, "https://x")), false);
    assert.equal(isMlPermissionDeniedError(new MlApiFetchError("429", 429, "https://x")), false);
    assert.equal(isMlPermissionDeniedError("PA_UNAUTHORIZED_RESULT_FROM_POLICIES"), false);
    assert.equal(isMlPermissionDeniedError(undefined), false);
  });
});
