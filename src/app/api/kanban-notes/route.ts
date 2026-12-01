import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { OperationCycleKind } from "@/generated/prisma/client";
import { requireOrganization } from "@/lib/api/api-auth";
import { parseJsonBody } from "@/lib/api/api-validation";
import { apiErrorPayload, logServerError } from "@/lib/infra/server-public-error";
import { kanbanNoteTextSchema } from "@/lib/kanban/kanban-notes";
import { createKanbanBoardNote } from "@/lib/kanban/kanban-notes-data";

const postBodySchema = z.object({
  kind: z.nativeEnum(OperationCycleKind),
  text: kanbanNoteTextSchema,
});

/** Nova nota avulsa no quadro (Compras ou Agendamento Full), compartilhada
 * pela organização. A lista inicial vem com a página do quadro. */
export async function POST(request: NextRequest) {
  const auth = await requireOrganization();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }

  const parsedBody = await parseJsonBody(request, postBodySchema);
  if (!parsedBody.ok) return parsedBody.response;
  const { kind, text } = parsedBody.data;

  try {
    const result = await createKanbanBoardNote(auth.ctx.organizationId, kind, text);
    if (!result.ok) {
      return NextResponse.json({ error: "kanban_notes_limit" }, { status: 409 });
    }
    return NextResponse.json({ note: result.note }, { status: 201 });
  } catch (e) {
    logServerError("api/kanban-notes POST", e);
    return NextResponse.json(apiErrorPayload(e, "kanban_note_create_failed"), { status: 500 });
  }
}
