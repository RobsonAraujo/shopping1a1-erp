import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loadOperationsBoards } from "@/lib/compras/replenishment-cycle-data";
import { requireOrganization } from "@/lib/api/api-auth";
import { apiErrorPayload, logServerError } from "@/lib/infra/server-public-error";

/** `?kind=purchase|full` filtra o quadro; qualquer outro valor (ou nenhum) mostra todos. */
const kindSchema = z.enum(["purchase", "full"]).optional().catch(undefined);

/**
 * GET carrega os quadros; POST é o "Sincronizar" da tela. Hoje os dois fazem a
 * mesma leitura — só o log e o código de erro mudam.
 */
async function respondWithBoards(
  request: NextRequest,
  logContext: string,
  errorCode: string,
) {
  const auth = await requireOrganization();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }
  const { token, userId, organizationId } = auth.ctx;
  const kind = kindSchema.parse(request.nextUrl.searchParams.get("kind") ?? undefined);

  try {
    const boards = await loadOperationsBoards(token, userId, organizationId, kind);
    return NextResponse.json(boards);
  } catch (e) {
    logServerError(logContext, e);
    return NextResponse.json(apiErrorPayload(e, errorCode), { status: 502 });
  }
}

export function GET(request: NextRequest) {
  return respondWithBoards(
    request,
    "api/replenishment-cycles GET",
    "replenishment_board_failed",
  );
}

export function POST(request: NextRequest) {
  return respondWithBoards(
    request,
    "api/replenishment-cycles POST sync",
    "replenishment_sync_failed",
  );
}
