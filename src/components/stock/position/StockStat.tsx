"use client";

import { PlanningInfoTrigger } from "@/components/shared/metrics/PlanningInfoTrigger";

/** Um número da gaveta do produto, com a explicação no ícone de ajuda. */
export function StockStat({
  label,
  value,
  hint,
  info,
}: {
  label: string;
  value: string;
  /** Linha curta embaixo do número. */
  hint?: string;
  /** Explicação completa (passar o mouse ou tocar no ícone). */
  info?: string;
}) {
  return (
    <div className="rounded-lg bg-[var(--muted)]/30 p-3">
      <p className="flex items-start justify-between gap-1 text-xs leading-tight text-[var(--muted-foreground)]">
        <span className="min-w-0">{label}</span>
        {info ? <PlanningInfoTrigger content={info} label={`O que é ${label}`} className="-my-1 -mr-1 h-6 w-6" /> : null}
      </p>
      <p className="text-lg font-semibold tabular-nums text-[var(--foreground)]">{value}</p>
      {hint ? <p className="text-[11px] text-[var(--muted-foreground)]">{hint}</p> : null}
    </div>
  );
}
