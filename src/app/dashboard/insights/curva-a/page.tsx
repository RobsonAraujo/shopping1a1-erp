import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { Trophy } from "lucide-react";
import {
  CurvaABackgroundRefresh,
  CurvaAFirstRead,
} from "@/components/insights/curva-a/CurvaARefresher";
import { CurvaASkeleton } from "@/components/insights/curva-a/CurvaASkeleton";
import { CurvaAView } from "@/components/insights/curva-a/CurvaAView";
import { UserFeedback } from "@/components/ui/user-feedback";
import { publicPageLoadMessage } from "@/lib/infra/server-public-error";
import { loadCurvaAPageData, type CurvaAPageData } from "@/lib/insights/curva-a/curva-a-data";
import { readSession } from "@/lib/mercadolibre/account/session";
import { getOrganizationContext } from "@/lib/organizations/context";

export const metadata: Metadata = {
  title: "Curva A",
};

/** Só banco: a leitura das vendas acontece depois, no máximo 1 vez por dia. */
async function CurvaASection({
  organizationId,
  userId,
}: {
  organizationId: string;
  userId: number;
}) {
  let data: CurvaAPageData;
  try {
    data = await loadCurvaAPageData(organizationId, userId);
  } catch (e) {
    return (
      <UserFeedback title="Não foi possível carregar a Curva A">
        {publicPageLoadMessage(
          "insights/curva-a",
          e,
          "Não foi possível carregar seus produtos agora. Tente de novo em instantes.",
        )}
      </UserFeedback>
    );
  }

  if (!data.view) return <CurvaAFirstRead />;
  return (
    <div className="space-y-8">
      {data.stale ? <CurvaABackgroundRefresh /> : null}
      <CurvaAView view={data.view} />
    </div>
  );
}

export default async function CurvaAPage() {
  const { accessToken: token, userId } = readSession(await cookies());
  if (!token || userId === undefined) return null;

  const orgContext = await getOrganizationContext();
  if (orgContext.status !== "active") return null;

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/10 text-[var(--primary)]">
          <Trophy className="size-5" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Curva A
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)] sm:text-[15px]">
            Os produtos que sustentam a sua loja.
          </p>
        </div>
      </header>

      <Suspense fallback={<CurvaASkeleton />}>
        <CurvaASection organizationId={orgContext.organization.id} userId={userId} />
      </Suspense>
    </div>
  );
}
