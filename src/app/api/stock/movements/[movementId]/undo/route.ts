import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOrganization } from "@/lib/api/api-auth";
import { parseQuery } from "@/lib/api/api-validation";
import { stockActionErrorResponse } from "@/lib/stock/stock-api-errors";
import { undoFullInbound } from "@/lib/stock/sync/stock-full-inbound";

const paramsSchema = z.object({ movementId: z.string().min(1).max(64) });

/**
 * Desfaz uma entrada automática no Full ("Entrou no Full"): as unidades voltam
 * ao Total no galpão. Só vale para entrada automática da própria organização.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ movementId: string }> },
) {
  const auth = await requireOrganization();
  if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: auth.status });
  const parsedParams = parseQuery(await params, paramsSchema);
  if (!parsedParams.ok) return parsedParams.response;
  try {
    await undoFullInbound({
      organizationId: auth.ctx.organizationId,
      movementId: parsedParams.data.movementId,
      mlUserId: auth.ctx.userId,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return stockActionErrorResponse("api/stock/movements/[movementId]/undo POST", e);
  }
}
