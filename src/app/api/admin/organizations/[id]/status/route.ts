import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/db";
import { apiErrorPayload, logServerError } from "@/lib/infra/server-public-error";
import { authorizeBearerSecret } from "@/lib/api/api-auth";
import { parseJsonBody } from "@/lib/api/api-validation";
import type { OrganizationStatus } from "@/generated/prisma";

const VALID_STATUSES = [
  "trialing",
  "active",
  "past_due",
  "canceled",
] as const satisfies readonly OrganizationStatus[];

const statusBodySchema = z.object({
  status: z.enum(VALID_STATUSES),
  note: z.string().optional(),
});

/**
 * Troca manual do status de pagamento de uma organização — sem gateway de
 * pagamento nesta fase. Uso: curl/Postman ou Prisma Studio direto.
 *
 *   curl -X PATCH .../api/admin/organizations/<id>/status \
 *     -H "Authorization: Bearer $ADMIN_SECRET" \
 *     -H "Content-Type: application/json" \
 *     -d '{"status":"active","note":"pago via Pix em 21/08"}'
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!authorizeBearerSecret(request, process.env.ADMIN_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const parsed = await parseJsonBody(request, statusBodySchema, { errorCode: "invalid_status" });
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  try {
    const organization = await prisma.organization.update({
      where: { id },
      data: {
        status: body.status,
        statusUpdatedAt: new Date(),
        statusNote: body.note ?? null,
      },
    });
    return NextResponse.json({ organization });
  } catch (e) {
    logServerError("api/admin/organizations/[id]/status", e);
    return NextResponse.json(apiErrorPayload(e, "update_failed"), {
      status: 404,
    });
  }
}
