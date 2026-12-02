import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOrganization } from "@/lib/api/api-auth";
import { parseQuery } from "@/lib/api/api-validation";
import { stockActionErrorResponse } from "@/lib/stock/stock-api-errors";
import { planStockCountApproval } from "@/lib/stock/counts/stock-count-approval";

// Sincroniza as vendas e lê a hora de despacho dos envios no ML antes de calcular.
export const maxDuration = 120;

const paramsSchema = z.object({ countId: z.string().min(1).max(64) });

/**
 * Prévia da aprovação: o ajuste que cada produto contado vai receber, acertado
 * pela hora em que foi contado. Só leitura (a sincronização de vendas, que
 * roda antes, é a mesma do segundo plano).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ countId: string }> },
) {
  const auth = await requireOrganization();
  if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: auth.status });
  const parsedParams = parseQuery(await params, paramsSchema);
  if (!parsedParams.ok) return parsedParams.response;
  const { organizationId, userId, token } = auth.ctx;
  try {
    const plan = await planStockCountApproval({
      organizationId,
      countId: parsedParams.data.countId,
      mlUserId: userId,
      accessToken: token,
    });
    return NextResponse.json(plan);
  } catch (e) {
    return stockActionErrorResponse("api/stock/counts/[countId]/preview GET", e);
  }
}
