import { prisma } from "@/lib/db/db";
import { toDbSellerId } from "@/lib/mercadolibre/account/seller-id";
import type { TutorialKey } from "@/lib/tutorials/tutorial-registry";

/**
 * Tutoriais que um login (conta do ML) já viu. "Mostrar de novo na próxima
 * vez" não passa por aqui: só "Pode sumir" grava.
 */

/** A maior versão do tutorial que este login já viu; `null` se nunca viu. */
export async function loadSeenTutorialVersion(
  organizationId: string,
  mlUserId: number,
  key: TutorialKey,
): Promise<number | null> {
  const row = await prisma.tutorialView.findFirst({
    where: { organizationId, mlUserId: toDbSellerId(mlUserId), tutorialKey: key },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  return row?.version ?? null;
}

export async function recordTutorialView(input: {
  organizationId: string;
  mlUserId: number;
  key: TutorialKey;
  version: number;
  outcome: "completed" | "skipped";
}): Promise<void> {
  const id = {
    organizationId: input.organizationId,
    mlUserId: toDbSellerId(input.mlUserId),
    tutorialKey: input.key,
    version: input.version,
  };
  const seenAt = new Date();
  await prisma.tutorialView.upsert({
    where: { organizationId_mlUserId_tutorialKey_version: id },
    create: { ...id, outcome: input.outcome, seenAt },
    // Pulou antes e agora foi até o fim: vale "completed". Concluído nunca volta a "skipped".
    update: input.outcome === "completed" ? { outcome: "completed", seenAt } : { seenAt },
  });
}
