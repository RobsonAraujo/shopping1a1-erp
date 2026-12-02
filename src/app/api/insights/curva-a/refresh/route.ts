import { NextResponse } from "next/server";
import { requireOrganization } from "@/lib/api/api-auth";
import { sseStreamResponse } from "@/lib/api/sse-stream-response";
import { logServerError } from "@/lib/infra/server-public-error";
import {
  refreshCurvaA,
  type CurvaARefreshProgress,
  type CurvaARefreshResult,
} from "@/lib/insights/curva-a/curva-a-refresh";
import { createCurvaARefreshDeps } from "@/lib/insights/curva-a/curva-a-store";

export const maxDuration = 300;

/**
 * Lê as vendas e recalcula a Curva A (SSE, com progresso). Sem parâmetros:
 * organização e vendedor vêm da sessão. No máximo uma leitura por dia; a
 * segunda chamada do dia responde `fresh` sem ir ao Mercado Livre.
 *
 * Sair da página não interrompe a leitura: ela termina e fica gravada.
 */
export async function POST(request: Request) {
  const auth = await requireOrganization();
  if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: auth.status });
  const { token, userId, organizationId } = auth.ctx;

  return sseStreamResponse<CurvaARefreshProgress, CurvaARefreshResult>(
    request,
    (send) =>
      refreshCurvaA(
        createCurvaARefreshDeps(organizationId, { mlUserId: userId, accessToken: token }),
        { onProgress: (progress) => send({ type: "progress", ...progress }) },
      ),
    (e) => {
      logServerError("api/insights/curva-a/refresh POST", e);
      return "curva_a_refresh_failed";
    },
  );
}
