"use client";

import { useState, type ReactNode } from "react";
import {
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  EyeOff,
  MoreHorizontal,
  RefreshCw,
  Target,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RotinaFloorBox } from "@/components/rotina/tasks/RotinaFloorBox";
import { RotinaRaiseBox } from "@/components/rotina/tasks/RotinaRaiseBox";
import {
  RotinaListingTargetForm,
  type ListingTargetDraft,
} from "@/components/rotina/targets/RotinaListingTargetForm";
import { RotinaTacosSimulator } from "@/components/rotina/simulator/RotinaTacosSimulator";
import { RotinaThumb } from "@/components/rotina/RotinaThumb";
import { ListingTypeTag } from "@/components/rotina/ListingTypeTag";
import { SegmentTag } from "@/components/rotina/SegmentTag";
import {
  RULE_ACCENT_CLASS,
  RULE_VISUALS,
  STATUS_PILL_CLASS,
} from "@/components/rotina/rule-visuals";
import { formatMoney, formatPercent, formatUnitsPerDay } from "@/lib/rotina/format";
import { ROTINA_RULES, TACOS_RULES } from "@/lib/rotina/rules/rule-registry";
import {
  PROMO_DISCOUNT_SHORTCUTS,
  buildSimulatorSuggestions,
} from "@/lib/rotina/simulator/simulator-suggestions";
import type { RotinaActionView } from "@/lib/rotina/view/view";
import type { RotinaRuleKey } from "@/lib/rotina/rules/rule-registry";
import { listingTypeName } from "@/lib/products/listing-groups/listing-option-label";
import {
  OPTION_TYPE_STRIPE_CLASS,
  OptionTypeBadge,
  optionTypeTone,
} from "@/components/products/OptionTypeBadge";
import { cn } from "@/lib/utils";

export type RotinaActionHandlers = {
  onDone: (action: RotinaActionView) => void;
  onSnooze: (action: RotinaActionView, days: number) => void;
  onDismiss: (action: RotinaActionView) => void;
  onRecalculate: (mlItemId: string) => void;
  onSaveTarget: (
    action: RotinaActionView,
    draft: ListingTargetDraft,
  ) => Promise<boolean>;
  busy: boolean;
};

const SHOW_DISCOUNT = new Set(["promo_expiring", "promo_missing"]);

/**
 * Tarefa de uma opção de venda do mesmo produto em outro grupo (ex.: a
 * Premium em "Ajustar margem"), para o atalho "também em".
 */
export type RotinaOtherTask = {
  rule: RotinaRuleKey;
  mlItemId: string;
  listingTypeId: string | null;
};

/** "Premium também em: Ajustar margem → · Colocar promoção →" */
export function RotinaOtherTasks({
  tasks,
  onOpenTask,
  className,
}: {
  tasks: readonly RotinaOtherTask[];
  onOpenTask?: (rule: RotinaRuleKey) => void;
  className?: string;
}) {
  if (tasks.length === 0) return null;
  const byOption = new Map<string, RotinaOtherTask[]>();
  for (const task of tasks) {
    const list = byOption.get(task.mlItemId) ?? [];
    list.push(task);
    byOption.set(task.mlItemId, list);
  }
  return (
    <div className={cn("flex flex-col gap-1 text-xs text-[var(--muted-foreground)]", className)}>
      {[...byOption.values()].map((optionTasks) => (
        <p key={optionTasks[0].mlItemId} className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <OptionTypeBadge
            label={listingTypeName(optionTasks[0].listingTypeId)}
            listingTypeId={optionTasks[0].listingTypeId}
            className="px-1.5 text-[11px]"
          />
          <span>também em:</span>
          {optionTasks.map((task, index) => (
            <span key={task.rule} className="inline-flex items-center">
              {onOpenTask ? (
                <button
                  type="button"
                  onClick={() => onOpenTask(task.rule)}
                  className="cursor-pointer font-medium text-[var(--primary)] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  {ROTINA_RULES[task.rule].taskLabel} →
                </button>
              ) : (
                <span className="font-medium text-[var(--foreground)]">
                  {ROTINA_RULES[task.rule].taskLabel}
                </span>
              )}
              {index < optionTasks.length - 1 ? <span aria-hidden>·</span> : null}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}

export const SNOOZE_OPTIONS = [
  { days: 1, label: "Até amanhã" },
  { days: 3, label: "Por 3 dias" },
  { days: 7, label: "Por 7 dias" },
] as const;

export const MENU_ITEM_CLASS =
  "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] focus-visible:bg-[var(--muted)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Controle unido do rodapé. No celular empilha (cada linha do tamanho do card);
 * a partir de `sm` vira uma barra só.
 */
export const GROUP_CLASS =
  "flex w-full flex-col divide-y divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--card)] shadow-sm sm:inline-flex sm:flex-row sm:items-stretch sm:divide-x sm:divide-y-0";

/** Um botão dentro de um grupo: sem borda, canto ou "pulo" próprio. */
export const SEGMENT_CLASS =
  "h-10 rounded-none px-3 shadow-none active:scale-100 focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=open]:bg-[var(--accent)] data-[state=open]:text-[var(--foreground)] sm:h-9";

/**
 * Feito (ou Ciente) + Adiar num controle só; o "⋯" de cada card entra como
 * `children`. Usado pelo card completo e pelo enxuto de "Sem venda recente".
 */
export function RotinaDecisionGroup({
  action,
  handlers,
  children,
}: {
  action: RotinaActionView;
  handlers: Pick<RotinaActionHandlers, "onDone" | "onSnooze" | "busy">;
  children?: ReactNode;
}) {
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  return (
    <div
      role="group"
      aria-label="Decidir esta ação"
      className={cn(GROUP_CLASS, "flex-row divide-x divide-y-0 sm:ml-auto sm:w-auto")}
    >
      <Button
        size="sm"
        variant="ghost"
        onClick={() => handlers.onDone(action)}
        disabled={handlers.busy}
        className={cn(
          SEGMENT_CLASS,
          "flex-1 text-emerald-800 hover:bg-emerald-50 hover:text-emerald-900 sm:flex-none",
        )}
      >
        <Check aria-hidden />
        {action.kind === "event" ? "Ciente" : "Feito"}
      </Button>

      <Popover open={snoozeOpen} onOpenChange={setSnoozeOpen}>
        <PopoverTrigger asChild>
          <Button
            size="sm"
            variant="ghost"
            disabled={handlers.busy}
            className={cn(SEGMENT_CLASS, "flex-1 gap-1.5 text-[var(--muted-foreground)] sm:flex-none")}
          >
            <Clock aria-hidden />
            Adiar
            <ChevronDown className="size-3.5! opacity-60" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-44 p-1">
          {SNOOZE_OPTIONS.map((option) => (
            <button
              key={option.days}
              type="button"
              className={MENU_ITEM_CLASS}
              onClick={() => {
                setSnoozeOpen(false);
                handlers.onSnooze(action, option.days);
              }}
            >
              {option.label}
            </button>
          ))}
        </PopoverContent>
      </Popover>

      {children}
    </div>
  );
}

const VERDICT_CLASS = {
  ok: "border-emerald-200/80 bg-emerald-50 text-emerald-900",
  bad: "border-rose-200/80 bg-rose-50 text-rose-900",
  neutral: "border-[var(--border)] bg-[var(--muted)]/40 text-[var(--muted-foreground)]",
} as const;

/** Preço que o simulador já abre testando, e os atalhos ao lado do campo. */
function simulatorSetup(action: RotinaActionView) {
  const catalog = action.catalog;
  const contested = catalog?.status === "losing" || catalog?.status === "shared";
  const raise = action.rule === "catalog_raise_price" ? (catalog?.raise ?? null) : null;
  const promo = action.rule === "promo_missing" || action.rule === "promo_expiring";
  const suggestions = buildSimulatorSuggestions({
    priceToWin: contested ? (catalog?.priceToWin ?? null) : null,
    suggestedPrice: contested ? (catalog?.suggestedPrice ?? null) : null,
    floor: action.floor,
    salePrice: action.listing.salePrice,
    discounts: promo ? PROMO_DISCOUNT_SHORTCUTS : undefined,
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

export function RotinaActionRow({
  action,
  handlers,
  timeZone,
  nested = false,
  otherTasks = [],
  onOpenTask,
}: {
  action: RotinaActionView;
  handlers: RotinaActionHandlers;
  timeZone: string;
  /**
   * Opção de venda dentro do bloco do produto (`RotinaProductBlock`): a foto
   * e o título já estão no cabeçalho do bloco; o card abre com o tipo em
   * destaque e o MLB.
   */
  nested?: boolean;
  /** Tarefas da outra opção do produto em outros grupos ("também em"). */
  otherTasks?: readonly RotinaOtherTask[];
  onOpenTask?: (rule: RotinaRuleKey) => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState(false);
  const [savingTarget, setSavingTarget] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const { listing } = action;
  const definition = ROTINA_RULES[action.rule];
  const visual = RULE_VISUALS[action.rule];
  const simulator = action.kind === "condition" ? simulatorSetup(action) : null;
  const VerdictIcon =
    action.verdict?.tone === "ok" ? CheckCircle2 : action.verdict?.tone === "bad" ? XCircle : null;
  const statusPill = visual.pill && visual.tone !== "neutral" ? visual.tone : null;
  const hasPills = statusPill !== null || action.isNew || action.continues;
  // PMA e TACOS de agora, para decidir — fora das tarefas cuja frase já diz isso.
  const facts: Array<{ key: string; label: string; value: string; hint?: string; warn?: boolean }> =
    [];
  if (listing.pmaPrice !== null && action.rule !== "below_pma") {
    facts.push({ key: "pma", label: "PMA", value: formatMoney(listing.pmaPrice) });
  }
  const tacosLabel = listing.adsPeriodDays ? `TACOS ${listing.adsPeriodDays}d` : "TACOS";
  if (listing.tacosPercent !== null && action.rule !== "tacos_above") {
    facts.push({
      key: "tacos",
      label: tacosLabel,
      value: formatPercent(listing.tacosPercent),
      hint: `· meta ${formatPercent(listing.tacosTargetPercent)}`,
      warn: listing.tacosPercent > listing.tacosTargetPercent,
    });
  } else if (action.rule === "margin_below_min" && listing.tacosMissing) {
    // "Ajustar margem" sempre diz de onde veio o ADS da conta, mesmo sem TACOS.
    facts.push(
      listing.tacosMissing === "spend_without_sales"
        ? {
            key: "tacos",
            label: tacosLabel,
            value: "—",
            hint: `· ${formatMoney(listing.adsCost ?? 0)} gastos sem venda`,
            warn: true,
          }
        : {
            key: "tacos",
            label: tacosLabel,
            value: listing.tacosMissing === "no_ads" ? "sem ADS" : "indisponível",
          },
    );
  }
  const optionLabel = listing.saleOption ? listingTypeName(listing.listingTypeId) : null;
  const meta = [
    nested ? null : listing.sku,
    nested ? null : listing.mlItemId,
    listing.unitsPerDay !== null ? formatUnitsPerDay(listing.unitsPerDay) : null,
    !action.isNew ? action.ageLabel : null,
  ].filter(Boolean);

  return (
    <li
      className={cn(
        "overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-[0_1px_2px_rgba(15,18,31,0.04)]",
        // Opção dentro do bloco do produto: a faixa diz o tipo (Clássico,
        // Premium), para as opções não ficarem iguais; o estado (Perdendo…)
        // continua na pílula.
        nested
          ? OPTION_TYPE_STRIPE_CLASS[optionTypeTone(listing.listingTypeId)]
          : RULE_ACCENT_CLASS[visual.tone],
      )}
    >
      <div className="flex gap-3 p-3 sm:gap-4 sm:p-4">
        {nested ? null : (
          <a
            href={listing.permalink}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={-1}
            aria-hidden
            className="shrink-0"
          >
            <RotinaThumb src={listing.imageUrl} size={56} className="size-12 sm:size-14" />
          </a>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-2">
            {nested ? (
              <a
                href={listing.permalink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-w-0 items-center gap-2 rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:flex-1"
                title={`${listing.title} · ${listing.mlItemId}`}
              >
                {optionLabel ? (
                  <OptionTypeBadge label={optionLabel} listingTypeId={listing.listingTypeId} />
                ) : null}
                <span className="truncate font-mono text-xs font-semibold text-[var(--foreground)]">
                  {listing.mlItemId}
                </span>
              </a>
            ) : (
              <a
                href={listing.permalink}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 truncate rounded text-sm font-semibold text-[var(--foreground)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:flex-1"
                title={listing.title}
              >
                {listing.title}
              </a>
            )}
            {hasPills ? (
              <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end">
                {statusPill ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                      STATUS_PILL_CLASS[statusPill].wrap,
                    )}
                  >
                    <span
                      className={cn("size-1.5 rounded-full", STATUS_PILL_CLASS[statusPill].dot)}
                      aria-hidden
                    />
                    {visual.pill}
                  </span>
                ) : null}
                {action.isNew ? (
                  <Badge variant="warning" className="px-1.5 py-0 text-[10px] uppercase">
                    Novo
                  </Badge>
                ) : null}
                {action.continues ? (
                  <Badge variant="muted" className="px-1.5 py-0 text-[10px]">
                    Continua
                  </Badge>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <SegmentTag segment={action.segment} />
            {optionLabel && !nested ? (
              <span
                className="inline-flex shrink-0 items-center gap-1"
                title={`Opção de venda do produto (${listing.saleOption?.optionsLabel}): preço, promoção e ADS são deste anúncio; a prioridade usa a venda do produto.`}
              >
                <OptionTypeBadge label={optionLabel} listingTypeId={listing.listingTypeId} />
              </span>
            ) : optionLabel ? null : (
              <ListingTypeTag listingTypeId={listing.listingTypeId} />
            )}
            <span className="min-w-0 truncate tabular-nums">{meta.join(" · ")}</span>
          </div>
          {otherTasks.length > 0 ? (
            <RotinaOtherTasks tasks={otherTasks} onOpenTask={onOpenTask} className="mt-1.5" />
          ) : null}

          <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-5">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium leading-snug text-[var(--foreground)]">
                {action.headline}
              </p>
              {action.details.length > 0 ? (
                <ul className="mt-1 space-y-0.5 text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                  {action.details.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              ) : null}

              {action.related ? (
                <p className="mt-1.5 text-[13px] text-[var(--muted-foreground)]">
                  Catálogo:{" "}
                  <a
                    href={action.related.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[var(--primary)] underline-offset-4 hover:underline"
                  >
                    {action.related.title}
                  </a>
                </p>
              ) : null}

              {facts.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Contexto do anúncio">
                  {facts.map((fact) => (
                    <li
                      key={fact.key}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--muted)]/40 px-2 py-0.5 text-xs text-[var(--muted-foreground)]"
                    >
                      {fact.label}
                      <strong
                        className={cn(
                          "font-semibold tabular-nums text-[var(--foreground)]",
                          fact.warn && "text-amber-800",
                        )}
                      >
                        {fact.value}
                      </strong>
                      {fact.hint ? <span className="tabular-nums">{fact.hint}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : null}

              {action.verdict ? (
                <p
                  className={cn(
                    "mt-2.5 inline-flex max-w-full items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium",
                    VERDICT_CLASS[action.verdict.tone],
                  )}
                >
                  {VerdictIcon ? (
                    <VerdictIcon className="mt-px size-3.5 shrink-0" aria-hidden />
                  ) : null}
                  {action.verdict.text}
                </p>
              ) : null}
            </div>

            {action.floor ? (
              <RotinaFloorBox
                floor={action.floor}
                showDiscount={SHOW_DISCOUNT.has(action.rule)}
                onRecalculate={
                  listing.hasHealth ? () => handlers.onRecalculate(listing.mlItemId) : undefined
                }
                recalculateDisabled={handlers.busy}
                className="lg:w-72 lg:shrink-0"
              />
            ) : null}
            {action.raisePanel ? (
              <RotinaRaiseBox panel={action.raisePanel} className="lg:w-72 lg:shrink-0" />
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--muted)]/20 px-3 py-2 sm:px-4">
        {/* Executar: simular aqui, ou abrir a tela do ML onde a tarefa é feita. */}
        <div role="group" aria-label="Executar a tarefa" className={cn(GROUP_CLASS, "sm:w-auto")}>
          {simulator ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSimulating((open) => !open)}
              aria-expanded={simulating}
              className={cn(
                SEGMENT_CLASS,
                "justify-between text-[var(--primary)] hover:text-[var(--primary)] aria-expanded:bg-[var(--accent)] sm:justify-center",
              )}
            >
              <span className="inline-flex items-center gap-2">
                <Calculator aria-hidden />
                {simulator.contested && simulator.defaultPrice !== null
                  ? `Simular a ${formatMoney(simulator.defaultPrice)}`
                  : "Simular preço"}
              </span>
              <ChevronDown
                className={cn(
                  "size-3.5! opacity-60 transition-transform",
                  simulating && "rotate-180",
                )}
                aria-hidden
              />
            </Button>
          ) : null}
          {[action.links.primary, ...action.links.extra].map((link) => (
            <Button
              key={link.href}
              asChild
              variant="ghost"
              size="sm"
              className={cn(SEGMENT_CLASS, "justify-between sm:justify-center")}
            >
              <a href={link.href} target="_blank" rel="noopener noreferrer">
                <span>{link.label}</span>
                <ExternalLink className="size-3.5! opacity-60" aria-hidden />
              </a>
            </Button>
          ))}
        </div>

        {/* Decidir num controle só: concluir, adiar, mais opções. */}
        <RotinaDecisionGroup action={action} handlers={handlers}>
          <Popover
            open={moreOpen}
            onOpenChange={(open) => {
              setMoreOpen(open);
              if (!open) setEditingTarget(false);
            }}
          >
            <PopoverTrigger asChild>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Mais opções"
                disabled={handlers.busy}
                className={cn(SEGMENT_CLASS, "w-10 px-0 text-[var(--muted-foreground)] sm:w-9")}
              >
                <MoreHorizontal aria-hidden />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className={cn(editingTarget ? "p-3" : "w-64 p-1")}>
              {editingTarget ? (
                <RotinaListingTargetForm
                  catalogListing={listing.catalogListing}
                  defaults={listing.target.defaults}
                  current={listing.target.own}
                  saving={savingTarget}
                  onCancel={() => setEditingTarget(false)}
                  onSave={async (draft) => {
                    setSavingTarget(true);
                    const ok = await handlers.onSaveTarget(action, draft);
                    setSavingTarget(false);
                    if (ok) {
                      setEditingTarget(false);
                      setMoreOpen(false);
                    }
                  }}
                />
              ) : (
                <>
                  <button
                    type="button"
                    className={MENU_ITEM_CLASS}
                    onClick={() => setEditingTarget(true)}
                  >
                    <Target className="size-4" aria-hidden />
                    Meta deste anúncio
                    {listing.minMarginOverridden || listing.tacosOverridden ? (
                      <span className="ml-auto text-[10px] text-[var(--muted-foreground)]">
                        própria
                      </span>
                    ) : null}
                  </button>
                  {listing.hasHealth ? (
                    <button
                      type="button"
                      className={MENU_ITEM_CLASS}
                      onClick={() => {
                        setMoreOpen(false);
                        handlers.onRecalculate(listing.mlItemId);
                      }}
                    >
                      <RefreshCw className="size-4" aria-hidden />
                      Recalcular este anúncio
                    </button>
                  ) : null}
                  <a
                    href={listing.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={MENU_ITEM_CLASS}
                    onClick={() => setMoreOpen(false)}
                  >
                    <ExternalLink className="size-4" aria-hidden />
                    Ver anúncio no ML
                  </a>
                  <div className="my-1 h-px bg-[var(--border)]" role="separator" />
                  <button
                    type="button"
                    className={MENU_ITEM_CLASS}
                    onClick={() => {
                      setMoreOpen(false);
                      handlers.onDismiss(action);
                    }}
                  >
                    <EyeOff className="size-4" aria-hidden />
                    <span className="min-w-0">
                      Ignorar &quot;{definition.settingsLabel}&quot; neste anúncio
                    </span>
                  </button>
                </>
              )}
            </PopoverContent>
          </Popover>
        </RotinaDecisionGroup>
      </div>

      {simulator && simulating ? (
        <div className="border-t border-[var(--border)] bg-[var(--muted)]/20 px-3 pb-3 sm:px-4 sm:pb-4">
          <RotinaTacosSimulator
            mlItemId={listing.mlItemId}
            listingTypeId={listing.listingTypeId}
            suggestions={simulator.suggestions}
            defaultPrice={simulator.defaultPrice}
            timeZone={timeZone}
            pmaPrice={listing.pmaPrice}
            initialBasis={TACOS_RULES.has(action.rule) ? "7d" : "today"}
          />
        </div>
      ) : null}
    </li>
  );
}
