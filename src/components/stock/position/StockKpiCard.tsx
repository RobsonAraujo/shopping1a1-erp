"use client";

import { Card } from "@/components/ui/card";
import { PlanningInfoTrigger } from "@/components/shared/metrics/PlanningInfoTrigger";
import { cn } from "@/lib/utils";

/** Indicador do topo da Posição do Estoque (número, linha de apoio e explicação no ícone de ajuda). */
export function StockKpiCard({
  label,
  value,
  hint,
  info,
  tone,
  tourId,
}: {
  label: string;
  value: string;
  hint: string;
  /** Explicação do número (ícone de ajuda: passar o mouse ou tocar). */
  info?: string;
  tone?: "attention";
  /** Âncora do tutorial guiado (`data-tour`). */
  tourId?: string;
}) {
  return (
    <Card
      data-tour={tourId}
      className={cn(
        "rounded-2xl p-4",
        tone === "attention" && "border-amber-500/30 bg-amber-500/[0.06]",
      )}
    >
      <p className="flex items-center gap-0.5 text-xs font-medium text-[var(--muted-foreground)]">
        {label}
        {info ? <PlanningInfoTrigger content={info} label={`O que é ${label}`} className="-my-1 h-6 w-6" /> : null}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-[var(--foreground)]">{value}</p>
      <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{hint}</p>
    </Card>
  );
}
