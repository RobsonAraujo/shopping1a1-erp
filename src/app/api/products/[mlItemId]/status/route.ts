import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorPayload, logServerError } from "@/lib/infra/server-public-error";
import { requireOrganization } from "@/lib/api/api-auth";
import { mlItemIdSchema, parseJsonBody, parseQuery } from "@/lib/api/api-validation";
import { setProductActiveStatus } from "@/lib/products/status/product-status-data";

type RouteContext = { params: Promise<{ mlItemId: string }> };

const paramsSchema = z.object({ mlItemId: mlItemIdSchema });

const statusPatchBodySchema = z.object({
  active: z.boolean(),
});

/** Endpoint isolado do PATCH principal (`/api/products/[mlItemId]`) de
 * propósito: aquele exige unitCostNf/extraCosts e dispara sugestão de
 * nivelamento de custo do DRE — misturar o toggle ativo/inativo ali
 * arriscaria regressão nessa lógica sensível. Usado por Produtos e pelo
 * "Desativar produto" do Kanban do Full. */
export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireOrganization();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }
  const { organizationId } = auth.ctx;

  const parsedParams = parseQuery(await context.params, paramsSchema);
  if (!parsedParams.ok) return parsedParams.response;
  const { mlItemId } = parsedParams.data;

  const parsedBody = await parseJsonBody(request, statusPatchBodySchema);
  if (!parsedBody.ok) return parsedBody.response;

  try {
    const result = await setProductActiveStatus(
      organizationId,
      mlItemId,
      parsedBody.data.active,
    );
    if (!result.ok) {
      return NextResponse.json({ error: "product_not_registered" }, { status: 404 });
    }
    return NextResponse.json({ product: result.product });
  } catch (e) {
    logServerError("api/products/[mlItemId]/status PATCH", e);
    return NextResponse.json(apiErrorPayload(e, "product_status_update_failed"), {
      status: 502,
    });
  }
}
