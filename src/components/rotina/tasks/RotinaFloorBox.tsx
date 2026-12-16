"use client";

import { AlertTriangle, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { RotinaFigureCell, RotinaFigurePanel } from "@/components/rotina/tasks/RotinaFigurePanel";
import { formatMoney, formatPercent } from "@/lib/rotina/format";
import type { RotinaFloorView } from "@/lib/rotina/floors/floor-view";
import { STATUS_TEXT_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

const TITLE = "Até onde dá para ir";

const REASON_TEXT: Record<RotinaFloorView["reason"], string> = {
  ok: "",
  missing_product_cost: "Sem custo cadastrado: não dá para calcular o preço mínimo.",
  impossible: "Nem com preço alto a margem mínima fecha: revise custo ou meta.",
  incomplete: "Faltam dados (alíquota ou composição do kit) para calcular o mínimo.",
  not_computed: "Preço mínimo ainda não calculado: clique em Atualizar.",
};

/** Rótulo do piso que vale: de onde ele saiu (após ADS, MC ou PMA). */
function floorLabel(floor: RotinaFloorView, target: string): string {
  if (floor.boundBy === "pma") return "Mínimo (é o seu PMA)";
  return floor.afterAdsPrice !== null
    ? `Mínimo para ${target} após ADS`
    : `Mínimo para ${target} pela MC`;
}

/**
 * "Até onde dá para ir" de uma ação: o piso que vale em destaque e, ao lado, só
 * os mínimos que dão outro número (MC, após ADS), o desconto máximo para
 * promoção e as faixas de preço a evitar.
 */
export function RotinaFloorBox({
  floor,
  showDiscount,
  onRecalculate,
  recalculateDisabled,
  className,
}: {
  floor: RotinaFloorView;
  showDiscount: boolean;
  onRecalculate?: () => void;
  recalculateDisabled?: boolean;
  className?: string;
}) {
  if (floor.effectivePrice === null) {
    return (
      <section
        aria-label={TITLE}
        className={cn("rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3.5", className)}
      >
        <h4 className="text-sm font-semibold text-[var(--foreground)]">{TITLE}</h4>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted-foreground)]">
          {REASON_TEXT[floor.reason] || REASON_TEXT.not_computed}
        </p>
      </section>
    );
  }

  const target = formatPercent(floor.targetPercent);
  const effective = floor.effectivePrice;
  const discountBase =
    showDiscount && floor.maxDiscountPercent !== null ? floor.discountBase : null;
  const otherFloors = [
    { key: "afterAds", label: "Após ADS", value: floor.afterAdsPrice },
    { key: "mc", label: "Pela MC", value: floor.mcPrice },
  ].filter(
    (item): item is { key: string; label: string; value: number } =>
      item.value !== null && Math.abs(item.value - effective) > 0.004,
  );
  const missingNote =
    floor.afterAdsMissing === "ads_unavailable"
      ? "O Product Ads não respondeu: vale o mínimo pela MC."
      : floor.afterAdsMissing === "spend_without_sales"
        ? "O ADS gastou sem vender: vale o mínimo pela MC."
        : null;
  const hasFooter =
    missingNote !== null || floor.bands.length > 0 || floor.stale || !floor.refined;

  return (
    <RotinaFigurePanel
      title={TITLE}
      className={className}
      footer={
        hasFooter ? (
          <>
            {missingNote ? <p className="text-[var(--muted-foreground)]">{missingNote}</p> : null}
            {floor.bands.map((band) => (
              <p
                key={`${band.from}-${band.to}`}
                className={cn("flex gap-2", STATUS_TEXT_CLASS.warning)}
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  Evite {formatMoney(band.from)} a {formatMoney(band.to)}: nessa faixa o
                  frete passa a ser seu e a margem fica abaixo de {target}.
                </span>
              </p>
            ))}
            {floor.stale ? (
              <p className="text-[var(--muted-foreground)]">
                Calculado com outra meta.{" "}
                {onRecalculate ? (
                  <button
                    type="button"
                    onClick={onRecalculate}
                    disabled={recalculateDisabled}
                    className={cn(
                      "cursor-pointer rounded font-medium text-[var(--primary)] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                      recalculateDisabled && "opacity-50",
                    )}
                  >
                    Recalcular
                  </button>
                ) : null}
              </p>
            ) : null}
            {!floor.refined ? (
              <p className="text-[var(--muted-foreground)]">
                Estimativa: o Mercado Livre não respondeu todas as cotações.
              </p>
            ) : null}
          </>
        ) : null
      }
    >
      <RotinaFigureCell label={floorLabel(floor, target)} value={formatMoney(effective)} emphasis />
      {otherFloors.map((item) => (
        <RotinaFigureCell key={item.key} label={item.label} value={formatMoney(item.value)} />
      ))}
      {discountBase !== null ? (
        <RotinaFigureCell
          label={
            <span className="inline-flex items-center gap-1">
              Desconto máx.
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="cursor-pointer rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                    aria-label="Sobre o desconto máximo"
                  >
                    <Info className="size-3.5" aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  Desconto inteiro sobre o preço original sem passar do mínimo. Ex.: preço
                  original R$ 100,00 e mínimo R$ 81,00 dão 19%. Não conta a parte que o
                  Mercado Livre banca na campanha: se ele bancar, sobra mais margem.
                </TooltipContent>
              </Tooltip>
            </span>
          }
          value={`${floor.maxDiscountPercent}%`}
          hint={`sobre ${formatMoney(discountBase)}`}
        />
      ) : null}
    </RotinaFigurePanel>
  );
}
