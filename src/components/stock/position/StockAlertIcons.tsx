"use client";

import { AlertTriangle, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { StockPositionRow } from "@/lib/stock/stock-page-data";

const ALERT_TEXT = {
  deposit_exceeds_own:
    "O Mercado Livre está anunciando no Depósito Flex/Agência mais do que existe no galpão. Risco de vender sem ter.",
  negative_own: "Saiu mais do que entrou: o Total no galpão ficou negativo. Falta lançar uma entrada ou fazer um ajuste.",
  ml_unread: "Não foi possível ler este produto no Mercado Livre na última sincronização.",
} as const;

/** Ícone de alerta de um produto na Posição (o texto abre ao passar o mouse). Precisa de um `TooltipProvider` acima. */
export function StockAlertIcons({ row }: { row: StockPositionRow }) {
  const shown = row.alerts.filter((a) => a !== "ml_unread");
  const unread = row.alerts.includes("ml_unread");
  if (shown.length === 0 && !unread) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex" onClick={(e) => e.stopPropagation()}>
          {shown.length > 0 ? (
            <AlertTriangle className="size-3.5 text-amber-600" aria-label="Alerta" />
          ) : (
            <Info className="size-3.5 text-[var(--muted-foreground)]" aria-label="Aviso" />
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs">
        {[...shown, ...(unread ? (["ml_unread"] as const) : [])].map((a) => (
          <p key={a}>{ALERT_TEXT[a]}</p>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}
