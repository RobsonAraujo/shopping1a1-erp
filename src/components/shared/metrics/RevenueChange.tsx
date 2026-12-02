import { ArrowDown, ArrowUp } from "lucide-react";
import { revenueChangePercent } from "@/lib/closed-periods";
import { formatMoneyWhole } from "@/lib/format-money";
import { formatPercent } from "@/lib/format-percent";
import { valueToneClass } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

/** "↑ 32%" contra o período anterior, do mesmo tamanho. Some quando não há com o que comparar. */
export function RevenueChange({
  revenue,
  previousRevenue,
  periodDays,
  onPrimary = false,
}: {
  revenue: number;
  previousRevenue: number;
  periodDays: number;
  /** Sobre o fundo azul: a seta diz a direção, a cor é a do texto. */
  onPrimary?: boolean;
}) {
  const change = revenueChangePercent(revenue, previousRevenue);
  if (change === null) return null;
  const Icon = change >= 0 ? ArrowUp : ArrowDown;
  return (
    <span
      title={`Contra os ${periodDays} dias anteriores (${formatMoneyWhole(previousRevenue)})`}
      className={cn(
        "inline-flex items-center gap-0.5 text-sm font-medium tabular-nums",
        !onPrimary && valueToneClass(change),
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{change >= 0 ? "Subiu " : "Caiu "}</span>
      {formatPercent(Math.abs(change), 0)}
    </span>
  );
}
