import Link from "next/link";
import { UserFeedback } from "@/components/ui/user-feedback";

/**
 * O Relatório de catálogo está desligado (`catalogCompetitionConfig.reportEnabled`).
 * Fica no lugar do relatório e da timeline para um link salvo não dar erro, e
 * diz onde a disputa de catálogo está agora.
 */
export function CatalogReportDisabledNotice() {
  return (
    <UserFeedback tone="info" title="Relatório de catálogo desativado">
      Quem está perdendo ou dividindo o catálogo agora aparece nas{" "}
      <Link href="/dashboard/acoes" prefetch={false} className="font-medium underline">
        Ações do dia
      </Link>
      , lido a cada &quot;Atualizar&quot;.
    </UserFeedback>
  );
}
