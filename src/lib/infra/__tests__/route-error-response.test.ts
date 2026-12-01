import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { UserFacingError } from "@/lib/api/user-facing-error";
import { routeErrorResponse } from "@/lib/infra/server-public-error";
import { OptionCadastroError } from "@/lib/products/product-options";
import { FullShipmentValidationError } from "@/lib/envios-full/full-shipment";

const originalConsoleError = console.error;
let logged: unknown[][] = [];

beforeEach(() => {
  logged = [];
  console.error = (...args: unknown[]) => {
    logged.push(args);
  };
});

afterEach(() => {
  console.error = originalConsoleError;
});

describe("routeErrorResponse", () => {
  it("erro esperado do domínio volta com a mensagem e o status da classe, sem log", async () => {
    const res = routeErrorResponse(
      new FullShipmentValidationError("Informe uma data de envio válida."),
      "api/full-shipments POST",
      "full_shipment_create_failed",
      502,
    );
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: "Informe uma data de envio válida." });
    assert.equal(logged.length, 0);
  });

  it("conflito de estado usa o status da própria classe (409)", async () => {
    const res = routeErrorResponse(
      new OptionCadastroError("Esta opção já foi removida."),
      "ctx",
      "product_option_remove_failed",
      502,
    );
    assert.equal(res.status, 409);
  });

  it("erro inesperado é registrado e volta como código genérico, sem detalhe interno", async () => {
    const res = routeErrorResponse(
      new Error("connect ECONNREFUSED 10.0.0.1:5432"),
      "api/tax-incentives PUT",
      "tax_incentive_save_failed",
      502,
    );
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), { error: "tax_incentive_save_failed" });
    assert.equal(logged.length, 1);
    assert.equal(logged[0]?.[0], "[api/tax-incentives PUT]");
  });

  it("status padrão é 500", () => {
    assert.equal(routeErrorResponse(new Error("x"), "ctx", "request_failed").status, 500);
  });

  it("UserFacingError guarda a causa original", () => {
    const cause = new Error("raiz");
    const error = new UserFacingError("Mensagem", { status: 422, cause });
    assert.equal(error.status, 422);
    assert.equal(error.cause, cause);
  });
});
