import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOrganization } from "@/lib/api/api-auth";
import { parseQuery } from "@/lib/api/api-validation";
import { apiErrorPayload, logServerError } from "@/lib/infra/server-public-error";
import { deleteKanbanBoardNote } from "@/lib/kanban/kanban-notes-data";

type RouteContext = { params: Promise<{ id: string }> };

const paramsSchema = z.object({ id: z.string().min(1).max(64) });

/** Apaga uma nota do quadro. Só apaga nota da organização da sessão: o id
 * de outra organização volta 404, sem dizer se existe. */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  const auth = await requireOrganization();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }

  const parsedParams = parseQuery(await context.params, paramsSchema);
  if (!parsedParams.ok) return parsedParams.response;

  try {
    const result = await deleteKanbanBoardNote(auth.ctx.organizationId, parsedParams.data.id);
    if (!result.ok) {
      return NextResponse.json({ error: "kanban_note_not_found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    logServerError("api/kanban-notes/[id] DELETE", e);
    return NextResponse.json(apiErrorPayload(e, "kanban_note_delete_failed"), { status: 500 });
  }
}
