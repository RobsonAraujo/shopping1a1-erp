import type { ReactNode } from "react";
import { UserFeedback } from "@/components/ui/user-feedback";

/** Motivo da pausa (`catalogCompetitionConfig.paused`), igual em toda tela. */
export const CATALOG_PAUSED_REASON =
  "A leitura do catálogo no Mercado Livre parou de atualizar e já estamos corrigindo.";

/** Aviso de catálogo em manutenção: o motivo e o que fica fora enquanto isso. */
export function CatalogPausedNotice({
  title = "Em manutenção",
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <UserFeedback tone="info" title={title}>
      {CATALOG_PAUSED_REASON} {children}
    </UserFeedback>
  );
}
