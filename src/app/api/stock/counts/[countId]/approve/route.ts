import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOrganization } from "@/lib/api/api-auth";
import { parseQuery } from "@/lib/api/api-validation";
import { stockActionErrorResponse } from "@/lib/stock/stock-api-errors";
import { approveStockCount } from "@/lib/stock/counts/stock-count-approval";

// Sincroniza as vendas, lê a hora de despacho no ML e grava no livro (LEDGER_TX_OPTIONS: até 60 s).
export const maxDuration = 120;

const paramsSchema = z.object({ countId: z.string().min(1).max(64) });

/**
 * Aprova o inventário: cada produto é acertado pela hora em que foi contado, e
 * cada diferença vira uma movimentação "Inventário".
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ countId: string }> },
) {
  const auth = await requireOrganization();
  if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: auth.status });
  const parsedParams = parseQuery(await params, paramsSchema);
  if (!parsedParams.ok) return parsedParams.response;
  const { organizationId, userId, token } = auth.ctx;
  try {
    const result = await approveStockCount({
      organizationId,
      countId: parsedParams.data.countId,
      mlUserId: userId,
      accessToken: token,
    });
    return NextResponse.json({ ok: true, adjusted: result.adjusted });
  } catch (e) {
    return stockActionErrorResponse("api/stock/counts/[countId]/approve POST", e);
  }
}
