import { formatMoneyBRL } from "@/lib/format-money";
import { formatUnits } from "@/components/stock/stock-format";
import { cn } from "@/lib/utils";

export type StockCountSummary = {
  counted: number;
  divergences: number;
  value: number;
  missing: number;
  surplus: number;
  /** Contados com venda ou lançamento desde a abertura: a diferença sai na aprovação. */
  settling: number;
};

/** Números do topo de um inventário: contados, com diferença, faltando/sobrando e impacto no valor. */
export function StockCountSummaryCards({ summary, total }: { summary: StockCountSummary; total: number }) {
  const progress = total > 0 ? Math.round((summary.counted / total) * 100) : 0;
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-4">
      <div>
        <p className="text-xs text-[var(--muted-foreground)]">Contados</p>
        <p className="text-xl font-semibold tabular-nums">
          {formatUnits(summary.counted)} <span className="text-sm font-normal text-[var(--muted-foreground)]">de {formatUnits(total)}</span>
        </p>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--muted)]">
          <div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div>
        <p className="text-xs text-[var(--muted-foreground)]">Com diferença</p>
        <p className="text-xl font-semibold tabular-nums">{formatUnits(summary.divergences)}</p>
        {summary.settling > 0 ? (
          <p className="text-xs text-[var(--muted-foreground)]">+ {formatUnits(summary.settling)} acertam na aprovação</p>
        ) : null}
      </div>
      <div>
        <p className="text-xs text-[var(--muted-foreground)]">Faltando / sobrando</p>
        <p className="text-xl font-semibold tabular-nums">
          −{formatUnits(summary.missing)} / +{formatUnits(summary.surplus)}
        </p>
      </div>
      <div>
        <p className="text-xs text-[var(--muted-foreground)]">Impacto no valor</p>
        <p className={cn("text-xl font-semibold tabular-nums", summary.value < 0 && "text-[var(--destructive)]")}>
          {formatMoneyBRL(summary.value)}
        </p>
      </div>
    </div>
  );
}
