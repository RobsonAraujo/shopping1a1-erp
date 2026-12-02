import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOrganization } from "@/lib/api/api-auth";
import { parseJsonBody, parseQuery } from "@/lib/api/api-validation";
import { stockActionErrorResponse } from "@/lib/stock/stock-api-errors";
import { saveStockCountLines } from "@/lib/stock/counts/stock-count-lines";
import { deleteStockCount } from "@/lib/stock/counts/stock-counts";

const paramsSchema = z.object({ countId: z.string().min(1).max(64) });

const bodySchema = z.object({
  lines: z
    .array(
      z.object({
        stockItemId: z.string().min(1).max(64),
        countedQty: z.number().int().min(0).max(10_000_000).nullable(),
        /** A caminho do Full (já saiu da prateleira, o ML ainda não recebeu). Ausente: mantém. */
        inTransitQty: z.number().int().min(0).max(10_000_000).nullable().optional(),
        note: z.string().max(300).nullable(),
      }),
    )
    .min(1)
    .max(2000),
});

/** Salva o que foi contado (digitação da folha) e devolve a hora da contagem de cada linha. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ countId: string }> },
) {
  const auth = await requireOrganization();
  if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: auth.status });
  const parsedParams = parseQuery(await params, paramsSchema);
  if (!parsedParams.ok) return parsedParams.response;
  const parsed = await parseJsonBody(request, bodySchema);
  if (!parsed.ok) return parsed.response;
  try {
    const result = await saveStockCountLines({
      organizationId: auth.ctx.organizationId,
      countId: parsedParams.data.countId,
      lines: parsed.data.lines,
    });
    return NextResponse.json({ ok: true, countedAt: result.countedAt });
  } catch (e) {
    return stockActionErrorResponse("api/stock/counts/[countId] PATCH", e);
  }
}

/** Exclui um inventário não aprovado (em contagem ou cancelado). */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ countId: string }> },
) {
  const auth = await requireOrganization();
  if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: auth.status });
  const parsedParams = parseQuery(await params, paramsSchema);
  if (!parsedParams.ok) return parsedParams.response;
  try {
    await deleteStockCount(auth.ctx.organizationId, parsedParams.data.countId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return stockActionErrorResponse("api/stock/counts/[countId] DELETE", e);
  }
}
