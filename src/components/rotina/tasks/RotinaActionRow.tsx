"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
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
import { OptionTypeBadge } from "@/components/products/OptionTypeBadge";
import { ListingTypeTag } from "@/components/rotina/ListingTypeTag";
import { RotinaThumb } from "@/components/rotina/RotinaThumb";
import { SegmentTag } from "@/components/rotina/SegmentTag";
import { RULE_ACCENT_CLASS, RULE_VISUALS, STATUS_PILL_CLASS } from "@/components/rotina/rule-visuals";
import { RotinaActionDetails } from "@/components/rotina/tasks/RotinaActionDetails";
import {
  MENU_ITEM_CLASS,
  RotinaDecisionGroup,
  SEGMENT_CLASS,
  type DecisionHandlers,
} from "@/components/rotina/tasks/RotinaDecisionGroup";
import type { RotinaOtherTask } from "@/components/rotina/tasks/RotinaOtherTasks";
import {
  RotinaListingTargetForm,
  type ListingTargetDraft,
} from "@/components/rotina/targets/RotinaListingTargetForm";
import { ItemPageLink } from "@/components/shared/listings/ItemPageLink";
import { listingTypeName } from "@/lib/products/listing-groups/listing-option-label";
import { formatUnitsPerDay } from "@/lib/rotina/format";
import { ROTINA_RULES, type RotinaRuleKey } from "@/lib/rotina/rules/rule-registry";
import { actionKeyFigure } from "@/lib/rotina/view/action-figures";
import type { RotinaActionView } from "@/lib/rotina/view/view";
import { STATUS_TEXT_CLASS, type StatusTone } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

export type RotinaActionHandlers = DecisionHandlers & {
  onDismiss: (action: RotinaActionView) => void;
  onRecalculate: (mlItemId: string) => void;
  onSaveTarget: (action: RotinaActionView, draft: ListingTargetDraft) => Promise<boolean>;
};

const VERDICT_TONE: Record<"ok" | "bad" | "neutral", StatusTone> = {
  ok: "ok",
  bad: "danger",
  neutral: "neutral",
};

/** "⋯": meta do anúncio, recalcular, ver no ML e ignorar a regra neste anúncio. */
function MoreMenu({ action, handlers }: { action: RotinaActionView; handlers: RotinaActionHandlers }) {
  const [open, setOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState(false);
  const [savingTarget, setSavingTarget] = useState(false);
  const { listing } = action;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setEditingTarget(false);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Mais opções"
          disabled={handlers.busy}
          className={cn(SEGMENT_CLASS, "w-11 px-0 text-[var(--foreground)]/80 sm:w-10")}
        >
          <MoreHorizontal aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className={cn(editingTarget ? "p-3" : "w-72 p-1")}>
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
                setOpen(false);
              }
            }}
          />
        ) : (
          <>
            <button type="button" className={MENU_ITEM_CLASS} onClick={() => setEditingTarget(true)}>
              <Target className="size-4" aria-hidden />
              Meta deste anúncio
              {listing.minMarginOverridden || listing.tacosOverridden ? (
                <span className="ml-auto text-xs text-[var(--muted-foreground)]">própria</span>
              ) : null}
            </button>
            {listing.hasHealth ? (
              <button
                type="button"
                className={MENU_ITEM_CLASS}
                onClick={() => {
                  setOpen(false);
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
              onClick={() => setOpen(false)}
            >
              <ExternalLink className="size-4" aria-hidden />
              Ver anúncio no ML
              <span className="ml-auto font-mono text-xs text-[var(--muted-foreground)]">
                {listing.mlItemId}
              </span>
            </a>
            <div className="my-1 h-px bg-[var(--border)]" role="separator" />
            <button
              type="button"
              className={MENU_ITEM_CLASS}
              onClick={() => {
                setOpen(false);
                handlers.onDismiss(action);
              }}
            >
              <EyeOff className="size-4" aria-hidden />
              <span className="min-w-0">
                Ignorar &quot;{ROTINA_RULES[action.rule].settingsLabel}&quot; neste anúncio
              </span>
            </button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Uma ação na lista do dia, numa linha: o problema e o alvo, um botão para
 * fazer no ML e o Feito. "Detalhes" abre os números e as ferramentas
 * (`RotinaActionDetails`).
 */
export function RotinaActionRow({
  action,
  handlers,
  timeZone,
  nested = false,
  showSegment = true,
  otherTasks = [],
  onOpenTask,
}: {
  action: RotinaActionView;
  handlers: RotinaActionHandlers;
  timeZone: string;
  /**
   * Opção de venda dentro do bloco do produto (`RotinaProductBlock`): a foto
   * e o título já estão no cabeçalho do bloco; a linha abre com o tipo em
   * destaque e o MLB.
   */
  nested?: boolean;
  /** Etiqueta Próprio/Catálogo: só quando a lista mostra os dois. */
  showSegment?: boolean;
  /** Tarefas da outra opção do produto em outros grupos ("também em"). */
  otherTasks?: readonly RotinaOtherTask[];
  onOpenTask?: (rule: RotinaRuleKey) => void;
}) {
  const [open, setOpen] = useState(false);
  const { listing } = action;
  const visual = RULE_VISUALS[action.rule];
  const statusPill = visual.pill && visual.tone !== "neutral" ? visual.tone : null;
  const keyFigure = actionKeyFigure(action);
  const optionLabel = listing.saleOption ? listingTypeName(listing.listingTypeId) : null;
  const verdictTone = action.verdict ? VERDICT_TONE[action.verdict.tone] : null;
  const VerdictIcon = verdictTone === "ok" ? CheckCircle2 : verdictTone === "danger" ? XCircle : null;
  const meta = [
    nested ? null : listing.sku,
    listing.unitsPerDay !== null ? formatUnitsPerDay(listing.unitsPerDay) : null,
    !action.isNew ? action.ageLabel : null,
  ].filter(Boolean);
  const detailsId = `rotina-details-${action.id}`;

  return (
    <li
      className={cn(
        "bg-[var(--card)]",
        // A faixa lateral é estado (perdendo, dividindo, ganhando com folga).
        nested ? null : RULE_ACCENT_CLASS[visual.tone],
      )}
    >
      <div className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-start lg:gap-6">
        <div className="flex min-w-0 flex-1 gap-3.5">
          {nested ? null : (
            <ItemPageLink mlItemId={listing.mlItemId} tabIndex={-1} aria-hidden className="shrink-0">
              <RotinaThumb src={listing.imageUrl} size={44} className="size-11 rounded-lg" />
            </ItemPageLink>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {nested && optionLabel ? (
                <OptionTypeBadge label={optionLabel} listingTypeId={listing.listingTypeId} />
              ) : null}
              <ItemPageLink
                mlItemId={listing.mlItemId}
                className={cn(
                  "min-w-0 truncate font-semibold text-[var(--foreground)]",
                  nested ? "font-mono text-sm" : "text-[15px]",
                )}
                title={`${listing.title} · ${listing.mlItemId}`}
              >
                {nested ? listing.mlItemId : listing.title}
              </ItemPageLink>
              {statusPill ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    STATUS_PILL_CLASS[statusPill].wrap,
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", STATUS_PILL_CLASS[statusPill].dot)} aria-hidden />
                  {visual.pill}
                </span>
              ) : null}
              {action.isNew ? (
                <Badge variant="warning" className="px-2 py-0.5 text-xs">
                  Novo
                </Badge>
              ) : null}
              {action.continues ? (
                <Badge variant="muted" className="px-2 py-0.5 text-xs">
                  Continua
                </Badge>
              ) : null}
            </div>
            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--muted-foreground)]">
              {showSegment ? <SegmentTag segment={action.segment} /> : null}
              {optionLabel && !nested ? (
                <span
                  className="inline-flex shrink-0 items-center"
                  title={`Opção de venda do produto (${listing.saleOption?.optionsLabel}): preço, promoção e ADS são deste anúncio; a prioridade usa a venda do produto.`}
                >
                  <OptionTypeBadge label={optionLabel} listingTypeId={listing.listingTypeId} />
                </span>
              ) : optionLabel ? null : (
                <ListingTypeTag listingTypeId={listing.listingTypeId} />
              )}
              {meta.length > 0 ? <span className="min-w-0 tabular-nums">{meta.join(" · ")}</span> : null}
            </div>
            <p className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[15px] leading-snug tabular-nums text-[var(--foreground)]">
              <span>{action.headline}</span>
              {keyFigure && !open ? (
                <span className="font-semibold text-[var(--primary)]">→ {keyFigure}</span>
              ) : null}
            </p>
            {action.verdict && verdictTone ? (
              <p className={cn("mt-1.5 flex items-start gap-1.5 text-sm", STATUS_TEXT_CLASS[verdictTone])}>
                {VerdictIcon ? <VerdictIcon className="mt-0.5 size-4 shrink-0" aria-hidden /> : null}
                {action.verdict.text}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
          <Button
            variant="ghost"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls={open ? detailsId : undefined}
            className="gap-1 px-2.5 text-[var(--foreground)]/80 aria-expanded:bg-[var(--muted)]"
          >
            Detalhes
            <ChevronDown className={cn("transition-transform", open && "rotate-180")} aria-hidden />
          </Button>
          <Button
            asChild
            variant="outline"
            className="flex-1 gap-1.5 font-semibold text-[var(--primary)] hover:text-[var(--primary)] sm:flex-none"
          >
            <a href={action.links.primary.href} target="_blank" rel="noopener noreferrer">
              {action.links.primary.label}
              <ExternalLink className="size-3.5! opacity-70" aria-hidden />
            </a>
          </Button>
          <RotinaDecisionGroup action={action} handlers={handlers}>
            <MoreMenu action={action} handlers={handlers} />
          </RotinaDecisionGroup>
        </div>
      </div>

      {open ? (
        <div id={detailsId} className={cn("pb-5 pr-4 sm:pr-5", nested ? "pl-4 sm:pl-5" : "pl-4 sm:pl-[78px]")}>
          <RotinaActionDetails
            action={action}
            timeZone={timeZone}
            onRecalculate={handlers.onRecalculate}
            busy={handlers.busy}
            otherTasks={otherTasks}
            onOpenTask={onOpenTask}
          />
        </div>
      ) : null}
    </li>
  );
}
