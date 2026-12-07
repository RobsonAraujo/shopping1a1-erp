import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  apiErrorPayload,
  ML_REAUTHORIZE_ERROR_CODE,
} from "../server-public-error";
import {
  ML_POLICY_DENIED_CODE,
  MlApiFetchError,
} from "@/lib/mercadolibre/fetch-with-retry";

describe("apiErrorPayload", () => {
  it("pede para reconectar quando o ML negou por permissão (MlApiFetchError)", () => {
    const error = new MlApiFetchError("403", 403, "https://x", ML_POLICY_DENIED_CODE);
    assert.deepEqual(apiErrorPayload(error, "promotions_failed"), {
      error: ML_REAUTHORIZE_ERROR_CODE,
    });
  });

  it("pede para reconectar quando a chamada com fetch direto trouxe o corpo do ML", () => {
    const error = new Error(`items/search failed: 403 {"code":"${ML_POLICY_DENIED_CODE}"}`);
    assert.deepEqual(apiErrorPayload(error, "products_load_failed"), {
      error: ML_REAUTHORIZE_ERROR_CODE,
    });
  });

  it("não pede para reconectar em outros erros do ML", () => {
    for (const error of [
      new MlApiFetchError("404", 404, "https://x"),
      new MlApiFetchError("429", 429, "https://x"),
      new MlApiFetchError("403", 403, "https://x", "FORBIDDEN"),
    ]) {
      assert.notEqual(apiErrorPayload(error, "generic").error, ML_REAUTHORIZE_ERROR_CODE);
    }
  });
});
