import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOrganization } from "@/lib/api/api-auth";
import { parseJsonBody } from "@/lib/api/api-validation";
import { apiErrorPayload, logServerError } from "@/lib/infra/server-public-error";
import { TUTORIAL_KEYS } from "@/lib/tutorials/tutorial-registry";
import { recordTutorialView } from "@/lib/tutorials/tutorial-views-data";

const bodySchema = z.object({
  key: z.enum(TUTORIAL_KEYS),
  version: z.number().int().min(1).max(1000),
  outcome: z.enum(["completed", "skipped"]),
});

/**
 * Grava que o login viu o tutorial ("Pode sumir"). O login vem da sessão,
 * nunca do corpo.
 */
export async function POST(request: Request) {
  const auth = await requireOrganization();
  if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: auth.status });
  const parsed = await parseJsonBody(request, bodySchema);
  if (!parsed.ok) return parsed.response;
  try {
    await recordTutorialView({
      organizationId: auth.ctx.organizationId,
      mlUserId: auth.ctx.userId,
      ...parsed.data,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    logServerError("[tutorials/views] POST", e);
    return NextResponse.json(apiErrorPayload(e, "tutorial_view_failed"), { status: 500 });
  }
}
