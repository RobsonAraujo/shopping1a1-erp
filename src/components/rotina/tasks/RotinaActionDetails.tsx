"use client";

import { useState } from "react";
import { Calculator, ChevronDown, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RotinaFigureCell, RotinaFigurePanel } from "@/components/rotina/tasks/RotinaFigurePanel";
import { RotinaFloorBox } from "@/components/rotina/tasks/RotinaFloorBox";
import {
  RotinaOtherTasks,
  type RotinaOtherTask,
} from "@/components/rotina/tasks/RotinaOtherTasks";
import { RotinaRaiseBox } from "@/components/rotina/tasks/RotinaRaiseBox";
import { RotinaTacosSimulator } from "@/components/rotina/simulator/RotinaTacosSimulator";
import { formatMoney } from "@/lib/rotina/format";
import { TACOS_RULES, type RotinaRuleKey } from "@/lib/rotina/rules/rule-registry";
import {
  PROMO_DISCOUNT_SHORTCUTS,
  buildSimulatorSuggestions,
} from "@/lib/rotina/simulator/simulator-suggestions";
import { actionFigures } from "@/lib/rotina/view/action-figures";
import type { RotinaActionView } from "@/lib/rotina/view/view";
import { cn } from "@/lib/utils";

const DISCOUNT_RULES = new Set<RotinaRuleKey>(["promo_expiring", "promo_missing", "no_recent_sales"]);

/**
 * Desconto máx. e atalhos de desconto: promoção e anúncio próprio parado
 * (baixar o preço). O parado de catálogo briga pelo preço p/ ganhar.
 */
function showsDiscount(action: RotinaActionView): boolean {
  return DISCOUNT_RULES.has(action.rule) && !action.listing.catalogListing;
}

const SECONDARY_BUTTON_CLASS = "h-11 gap-1.5 px-3.5 text-sm sm:h-10";

/** Preço que o simulador já abre testando, e os atalhos ao lado do campo. */
function simulatorSetup(action: RotinaActionView) {
  const catalog = action.catalog;
  const contested = catalog?.status === "losing" || catalog?.status === "shared";
  const raise = action.rule === "catalog_raise_price" ? (catalog?.raise ?? null) : null;
  const suggestions = buildSimulatorSuggestions({
    priceToWin: contested ? (catalog?.priceToWin ?? null) : null,
    suggestedPrice: contested ? (catalog?.suggestedPrice ?? null) : null,
    floor: action.floor,
    salePrice: action.listing.salePrice,
    discounts: showsDiscount(action) ? PROMO_DISCOUNT_SHORTCUTS : undefined,
    raise,
  });
  const defaultPrice = raise
    ? (raise.winCeiling ?? action.listing.salePrice)
    : contested
      ? (catalog?.suggestedPrice ?? catalog?.priceToWin ?? action.listing.salePrice)
      : (action.floor?.effectivePrice ?? action.listing.salePrice);
  // O botão diz o preço quando ele é o alvo da tarefa (ganhar ou subir).
  const pricedLabel = contested || (raise !== null && raise.winCeiling !== null);
  return { suggestions, defaultPrice: defaultPrice ?? null, contested: pricedLabel };
}

/** "Detalhes ⌄" da linha: abre e fecha a `RotinaActionDetails`. */
export function RotinaDetailsToggle({
  open,
  onToggle,
  controls,
}: {
  open: boolean;
  onToggle: () => void;
  /** Id do painel aberto. */
  controls: string;
}) {
  return (
    <Button
      variant="ghost"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      className="gap-1 px-2.5 text-[var(--foreground)]/80 aria-expanded:bg-[var(--muted)]"
    >
      Detalhes
      <ChevronDown className={cn("transition-transform", open && "rotate-180")} aria-hidden />
    </Button>
  );
}

/**
 * A linha aberta: o que explica a tarefa, todos os números (sem repetir o que a
 * linha fechada já diz) e as ferramentas de apoio (Simular, concorrência).
 */
export function RotinaActionDetails({
  action,
  timeZone,
  onRecalculate,
  busy,
  otherTasks = [],
  onOpenTask,
  className,
}: {
  action: RotinaActionView;
  timeZone: string;
  onRecalculate: (mlItemId: string) => void;
  busy: boolean;
  otherTasks?: readonly RotinaOtherTask[];
  onOpenTask?: (rule: RotinaRuleKey) => void;
  className?: string;
}) {
  const [simulating, setSimulating] = useState(false);
  const { listing } = action;
  const simulator = action.kind === "condition" ? simulatorSetup(action) : null;
  const figures = actionFigures(action);
  const hasPanels = figures.length > 0 || action.floor !== null || action.raisePanel !== null;

  return (
    <div className={cn("space-y-4", className)}>
      {action.details.length > 0 || action.related ? (
        <ul className="space-y-1 text-sm leading-relaxed text-[var(--foreground)]/85">
          {action.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
          {action.related ? (
            <li>
              Catálogo:{" "}
              <a
                href={action.related.permalink}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--primary)] underline-offset-4 hover:underline"
              >
                {action.related.title}
              </a>
            </li>
          ) : null}
        </ul>
      ) : null}

      {hasPanels ? (
        <div className="grid gap-4 md:grid-cols-2">
          {figures.length > 0 ? (
            <RotinaFigurePanel title="Números do anúncio">
              {figures.map((figure) => (
                <RotinaFigureCell
                  key={figure.key}
                  label={figure.label}
                  value={figure.value}
                  hint={figure.hint}
                  warn={figure.warn}
                />
              ))}
            </RotinaFigurePanel>
          ) : null}
          {action.floor ? (
            <RotinaFloorBox
              floor={action.floor}
              showDiscount={showsDiscount(action)}
              onRecalculate={listing.hasHealth ? () => onRecalculate(listing.mlItemId) : undefined}
              recalculateDisabled={busy}
            />
          ) : null}
          {action.raisePanel ? <RotinaRaiseBox panel={action.raisePanel} /> : null}
        </div>
      ) : null}

      {otherTasks.length > 0 ? <RotinaOtherTasks tasks={otherTasks} onOpenTask={onOpenTask} /> : null}

      {simulator || action.links.extra.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {simulator ? (
            <Button
              variant="outline"
              onClick={() => setSimulating((open) => !open)}
              aria-expanded={simulating}
              className={cn(SECONDARY_BUTTON_CLASS, "aria-expanded:bg-[var(--accent)]")}
            >
              <Calculator aria-hidden />
              {simulator.contested && simulator.defaultPrice !== null
                ? `Simular a ${formatMoney(simulator.defaultPrice)}`
                : "Simular preço"}
              <ChevronDown
                className={cn("size-3.5! opacity-60 transition-transform", simulating && "rotate-180")}
                aria-hidden
              />
            </Button>
          ) : null}
          {action.links.extra.map((link) => (
            <Button key={link.href} asChild variant="outline" className={SECONDARY_BUTTON_CLASS}>
              <a href={link.href} target="_blank" rel="noopener noreferrer">
                {link.label}
                <ExternalLink className="size-3.5! opacity-60" aria-hidden />
              </a>
            </Button>
          ))}
        </div>
      ) : null}

      {simulator && simulating ? (
        <RotinaTacosSimulator
          mlItemId={listing.mlItemId}
          listingTypeId={listing.listingTypeId}
          suggestions={simulator.suggestions}
          defaultPrice={simulator.defaultPrice}
          timeZone={timeZone}
          pmaPrice={listing.pmaPrice}
          initialBasis={TACOS_RULES.has(action.rule) ? "7d" : "today"}
        />
      ) : null}
    </div>
  );
}
