import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { catalogReportDisabledResponse } from "@/lib/catalog-report/catalog-report-disabled";

describe("catalogReportDisabledResponse", () => {
  it("answers 404 while the report is off", async () => {
    const response = catalogReportDisabledResponse(false);
    assert.ok(response);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Not found" });
  });

  it("lets the route go on when the report is on", () => {
    assert.equal(catalogReportDisabledResponse(true), null);
  });
});
