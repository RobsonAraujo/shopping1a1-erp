import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { RotinaPageClient } from "@/components/rotina/RotinaPageClient";
import { RotinaSkeleton } from "@/components/rotina/RotinaSkeleton";
import { UserFeedback } from "@/components/ui/user-feedback";
import { publicPageLoadMessage } from "@/lib/infra/server-public-error";
import { readSession } from "@/lib/mercadolibre/account/session";
import { getOrganizationContext } from "@/lib/organizations/context";
import { loadRotinaView } from "@/lib/rotina/view/rotina-view-data";

const LOAD_ERROR_MESSAGE =
  "Não foi possível carregar as Ações do dia agora. Tente de novo em instantes.";

/** Só banco: o cálculo pesado (ML) acontece no botão Atualizar. */
async function RotinaSection({ organizationId }: { organizationId: string }) {
  let view: Awaited<ReturnType<typeof loadRotinaView>>;
  try {
    view = await loadRotinaView(organizationId);
  } catch (e) {
    return (
      <UserFeedback title="Não foi possível carregar as Ações do dia">
        {publicPageLoadMessage("dashboard/acoes", e, LOAD_ERROR_MESSAGE)}
      </UserFeedback>
    );
  }
  return <RotinaPageClient view={view} />;
}

export const metadata: Metadata = {
  title: "Ações do dia",
};

export default async function RotinaPage() {
  const cookieStore = await cookies();
  const { accessToken: token, userId } = readSession(cookieStore);
  if (!token || userId === undefined) return null;

  const orgContext = await getOrganizationContext();
  if (orgContext.status !== "active") return null;

  return (
    <Suspense fallback={<RotinaSkeleton />}>
      <RotinaSection organizationId={orgContext.organization.id} />
    </Suspense>
  );
}
