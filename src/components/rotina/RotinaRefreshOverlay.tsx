"use client";

import { Button } from "@/components/ui/button";
import { BlockingOverlay, BlockingOverlayProgress } from "@/components/ui/blocking-overlay";
import type { RotinaRefreshUiState } from "@/components/rotina/use-rotina-refresh";

/**
 * Bloqueia a tela durante o "Atualizar" (mesmo padrão do sync do DRE): a rodada
 * consulta o Mercado Livre por minutos e o usuário precisa ver o que está
 * acontecendo. Parar é seguro — cada lote já foi gravado.
 */
export function RotinaRefreshOverlay({
  state,
  onStop,
}: {
  state: RotinaRefreshUiState;
  onStop: () => void;
}) {
  if (!state.running) return null;

  const percent =
    state.total > 0 ? Math.min(100, Math.round((state.done / state.total) * 100)) : null;
  const title =
    state.scope === "items" ? "Recalculando o anúncio" : "Atualizando seus anúncios";

  return (
    <BlockingOverlay title={title} description={state.message}>
      {percent !== null ? (
        <BlockingOverlayProgress
          className="mt-3"
          percent={percent}
          label={`${state.done} de ${state.total} anúncios`}
        />
      ) : null}
      <p className="mt-3 text-xs leading-relaxed text-[var(--muted-foreground)]">
        {state.scope === "items"
          ? "Cotando taxa e frete no Mercado Livre para achar o preço mínimo."
          : "Consultando o Mercado Livre: margem, preço mínimo, ADS e promoções de cada anúncio. Costuma levar alguns minutos."}
      </p>
      {state.scope === "all" ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={onStop}
        >
          Parar aqui
        </Button>
      ) : null}
      {state.scope === "all" ? (
        <p className="mt-1.5 text-[11px] text-[var(--muted-foreground)]">
          O que já foi calculado fica salvo; a próxima atualização continua daqui.
        </p>
      ) : null}
    </BlockingOverlay>
  );
}
