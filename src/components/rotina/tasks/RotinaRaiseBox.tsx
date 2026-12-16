import { AlertTriangle } from "lucide-react";
import { RotinaFigureCell, RotinaFigurePanel } from "@/components/rotina/tasks/RotinaFigurePanel";
import { formatMoney, formatMoneyWhole, formatPercent } from "@/lib/rotina/format";
import type { RotinaRaisePanel } from "@/lib/rotina/view/view";
import { STATUS_TEXT_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

/**
 * "Até onde dá para subir" do card de subida no catálogo: o teto para seguir
 * ganhando em destaque (como o piso no painel do mínimo), o ganho logo abaixo,
 * e hoje → dividir para situar. Tudo estimativa.
 */
export function RotinaRaiseBox({
  panel,
  className,
}: {
  panel: RotinaRaisePanel;
  className?: string;
}) {
  const hasFooter = panel.monthlyGain !== null || panel.warnings.length > 0;
  return (
    <RotinaFigurePanel
      title="Até onde dá para subir · estimativa"
      className={className}
      footer={
        hasFooter ? (
          <>
            {panel.monthlyGain !== null ? (
              <p className="text-[var(--muted-foreground)]">
                ≈{" "}
                <strong className="font-semibold tabular-nums text-[var(--foreground)]">
                  +{formatMoneyWhole(panel.monthlyGain)}
                </strong>{" "}
                por mês, antes de taxa e imposto
              </p>
            ) : null}
            {panel.warnings.map((warning) => (
              <p key={warning} className={cn("flex gap-2", STATUS_TEXT_CLASS.warning)}>
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{warning}</span>
              </p>
            ))}
          </>
        ) : null
      }
    >
      <RotinaFigureCell
        label="Ganhar sozinho até"
        value={`~${formatMoney(panel.winCeiling)}`}
        hint={
          <span className={cn("font-medium", STATUS_TEXT_CLASS.ok)}>
            +{formatMoney(panel.gainPerUnit)} por venda (+{formatPercent(panel.gainPercent)})
          </span>
        }
        emphasis
      />
      <RotinaFigureCell label="Hoje" value={formatMoney(panel.currentPrice)} />
      <RotinaFigureCell label="Dividir o 1º lugar" value={`~${formatMoney(panel.shareCeiling)}`} />
    </RotinaFigurePanel>
  );
}
