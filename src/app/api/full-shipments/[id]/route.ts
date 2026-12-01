import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteFullShipment,
  updateFullShipment,
} from "@/lib/envios-full/full-shipment-data";
import { apiErrorPayload, logServerError, routeErrorResponse } from "@/lib/infra/server-public-error";
import { requireOrganization } from "@/lib/api/api-auth";
import { parseJsonBody } from "@/lib/api/api-validation";

type RouteContext = { params: Promise<{ id: string }> };

const patchShipmentSchema = z
  .object({
    shippedAt: z.coerce.date({ error: "Informe uma data de envio válida." }),
    totalCost: z.coerce.number().finite(),
    totalUnits: z.coerce.number().finite(),
    notes: z.string().nullable(),
  })
  .partial();

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireOrganization();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }

  const { id } = await context.params;
  const parsedBody = await parseJsonBody(request, patchShipmentSchema);
  if (!parsedBody.ok) return parsedBody.response;

  try {
    const shipment = await updateFullShipment(
      auth.ctx.organizationId,
      id,
      parsedBody.data,
    );
    return NextResponse.json({ shipment });
  } catch (e) {
    return routeErrorResponse(e, "api/full-shipments/[id] PATCH", "full_shipment_update_failed", 502);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const auth = await requireOrganization();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }

  const { id } = await context.params;

  try {
    await deleteFullShipment(auth.ctx.organizationId, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    logServerError("api/full-shipments/[id] DELETE", e);
    return NextResponse.json(apiErrorPayload(e, "full_shipment_delete_failed"), {
      status: 502,
    });
  }
}
