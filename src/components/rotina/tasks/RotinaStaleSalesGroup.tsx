"use client";

import { useState } from "react";
import { ExternalLink, EyeOff, MoreHorizontal } from "lucide-react";
import { ListingTypeTag } from "@/components/rotina/ListingTypeTag";
import { RotinaThumb } from "@/components/rotina/RotinaThumb";
import { SegmentTag } from "@/components/rotina/SegmentTag";
import { RULE_ACCENT_CLASS, RULE_VISUALS, STATUS_PILL_CLASS } from "@/components/rotina/rule-visuals";
import {
  RotinaActionDetails,
  RotinaDetailsToggle,
} from "@/components/rotina/tasks/RotinaActionDetails";
import type { RotinaActionHandlers } from "@/components/rotina/tasks/RotinaActionRow";
import {
  MENU_ITEM_CLASS,
  RotinaDecisionGroup,
  SEGMENT_CLASS,
} from "@/components/rotina/tasks/RotinaDecisionGroup";
import { RotinaGroupHeader } from "@/components/rotina/tasks/RotinaGroupHeader";
import { previewNames } from "@/components/rotina/tasks/RotinaTaskGroup";
import { ItemPageLink } from "@/components/shared/listings/ItemPageLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatMoney } from "@/lib/rotina/format";
import {
  NO_RECENT_SALES_QUICK_DAYS,
  noRecentSalesDayOptions,
} from "@/lib/rotina/view/no-recent-sales";
import { ROTINA_RULES } from "@/lib/rotina/rules/rule-registry";
import { actionKeyFigure } from "@/lib/rotina/view/action-figures";
import { sellerListingModifyUrl } from "@/lib/mercadolibre/links/seller-listing-url";
import type { RotinaActionView } from "@/lib/rotina/view/view";
import { cn } from "@/lib/utils";

/** "⋯" da linha: ver no ML e ignorar (as metas não mudam esta regra). */
function StaleMoreMenu({
  action,
  handlers,
}: {
  action: RotinaActionView;
  handlers: Pick<RotinaActionHandlers, "onDismiss" | "busy">;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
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
      <PopoverContent align="end" className="w-72 p-1">
        <a
          href={action.listing.permalink}
          target="_blank"
          rel="noopener noreferrer"
          className={MENU_ITEM_CLASS}
          onClick={() => setOpen(false)}
        >
          <ExternalLink className="size-4" aria-hidden />
          Ver anúncio no ML
          <span className="ml-auto font-mono text-xs text-[var(--muted-foreground)]">
            {action.listing.mlItemId}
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
            Ignorar &quot;{ROTINA_RULES.no_recent_sales.settingsLabel}&quot; neste anúncio
          </span>
        </button>
      </PopoverContent>
    </Popover>
  );
}

function daysLabel(days: number): string {
  return days === 1 ? "1 dia" : `${days} dias`;
}

/**
 * Um anúncio parado, numa linha: quando vendeu, o que dá para mexer e o que
 * fazer. "Detalhes" abre os mesmos números e o Simular dos outros cards.
 */
function StaleRow({
  row,
  handlers,
  showSegment,
  timeZone,
}: {
  row: RotinaActionView;
  handlers: RotinaActionHandlers;
  showSegment: boolean;
  timeZone: string;
}) {
  const [open, setOpen] = useState(false);
  const visual = RULE_VISUALS.no_recent_sales;
  const listing = row.listing;
  const keyFigure = actionKeyFigure(row);
  const detailsId = `rotina-details-${row.id}`;
  const diagnosis = row.staleSales?.diagnosis ?? [];
  const meta = [
    listing.saleOption ? `produto com ${listing.saleOption.optionsLabel}` : null,
    listing.sku,
    listing.salePrice !== null ? formatMoney(listing.salePrice) : null,
  ].filter(Boolean);
  return (
    <li className={cn("bg-[var(--card)]", RULE_ACCENT_CLASS[visual.tone])}>
      <div className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-start lg:gap-6">
        <div className="flex min-w-0 flex-1 gap-3.5">
          <ItemPageLink mlItemId={listing.mlItemId} tabIndex={-1} aria-hidden className="shrink-0">
            <RotinaThumb src={listing.imageUrl} size={44} className="size-11 rounded-lg" />
          </ItemPageLink>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <ItemPageLink
                mlItemId={listing.mlItemId}
                title={`${listing.title} · ${listing.mlItemId}`}
                className="min-w-0 truncate text-[15px] font-semibold text-[var(--foreground)]"
              >
                {listing.title}
              </ItemPageLink>
              {visual.pill ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    STATUS_PILL_CLASS[visual.tone].wrap,
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", STATUS_PILL_CLASS[visual.tone].dot)} aria-hidden />
                  {visual.pill}
                </span>
              ) : null}
              {row.continues ? (
                <Badge variant="muted" className="px-2 py-0.5 text-xs">
                  Continua
                </Badge>
              ) : null}
            </div>
            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--muted-foreground)]">
              {showSegment ? <SegmentTag segment={row.segment} /> : null}
              <ListingTypeTag listingTypeId={listing.listingTypeId} />
              {meta.length > 0 ? <span className="min-w-0 tabular-nums">{meta.join(" · ")}</span> : null}
            </div>
            <p className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[15px] leading-snug tabular-nums text-[var(--foreground)]">
              <span>{row.headline}</span>
              {keyFigure && !open ? (
                <span className="font-semibold text-[var(--primary)]">→ {keyFigure}</span>
              ) : null}
            </p>
            {diagnosis.length > 0 ? (
              <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                Dá para mexer: {diagnosis.join(" · ")}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
          <RotinaDetailsToggle
            open={open}
            onToggle={() => setOpen((value) => !value)}
            controls={detailsId}
          />
          <Button
            asChild
            variant="outline"
            className="flex-1 gap-1.5 font-semibold text-[var(--primary)] hover:text-[var(--primary)] sm:flex-none"
          >
            <a href={sellerListingModifyUrl(listing.mlItemId)} target="_blank" rel="noopener noreferrer">
              Editar anúncio
              <ExternalLink className="size-3.5! opacity-70" aria-hidden />
            </a>
          </Button>
          <RotinaDecisionGroup action={row} handlers={handlers}>
            <StaleMoreMenu action={row} handlers={handlers} />
          </RotinaDecisionGroup>
        </div>
      </div>
      {open ? (
        <div id={detailsId} className="pb-5 pl-4 pr-4 sm:pl-[78px] sm:pr-5">
          <RotinaActionDetails
            action={row}
            timeZone={timeZone}
            onRecalculate={handlers.onRecalculate}
            busy={handlers.busy}
          />
        </div>
      ) : null}
    </li>
  );
}

/**
 * Grupo "Sem venda recente": uma linha por anúncio com o diagnóstico do retrato
 * e Feito / Adiar / Ignorar. O prazo N fica no topo do grupo (persistido no
 * navegador), só até os dias de vendas lidos — mudar o dia não relê o banco.
 */
export function RotinaStaleSalesGroup({
  actions: rows,
  handlers,
  days,
  onDaysChange,
  salesWindowDays,
  configuredWindowDays,
  onOpenTargets,
  open,
  onToggle,
  showSegment = true,
  timeZone,
}: {
  actions: RotinaActionView[];
  handlers: RotinaActionHandlers;
  days: number;
  onDaysChange: (days: number) => void;
  /** Maior janela lida entre os candidatos: teto dos dias. */
  salesWindowDays: number | null;
  /** Dias pedidos em Metas (valem no próximo Atualizar). */
  configuredWindowDays: number;
  onOpenTargets: () => void;
  open: boolean;
  onToggle: () => void;
  showSegment?: boolean;
  timeZone: string;
}) {
  const sectionId = "rotina-group-no_recent_sales";
  const panelId = `${sectionId}-panel`;
  const dayOptions = noRecentSalesDayOptions(salesWindowDays);
  const pendingWindow = salesWindowDays !== null && configuredWindowDays !== salesWindowDays;
  const canReadMore = !dayOptions.includes(NO_RECENT_SALES_QUICK_DAYS.at(-1) ?? 0);

  return (
    <section
      id={sectionId}
      className={cn(
        "overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] transition-shadow",
        open ? "shadow-sm" : "hover:shadow-sm",
      )}
    >
      <RotinaGroupHeader
        rule="no_recent_sales"
        count={rows.length}
        preview={rows.length > 0 ? previewNames(rows) : `Nenhum em ${daysLabel(days)}`}
        thumbs={rows.map((row) => ({ id: row.id, src: row.listing.imageUrl }))}
        open={open}
        onToggle={onToggle}
        panelId={panelId}
      />

      {open ? (
        <div id={panelId} className="border-t border-[var(--border)]">
          <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Prazo sem venda">
              <span className="mr-1 text-sm text-[var(--muted-foreground)]">Sem venda em</span>
              {dayOptions.map((option) => (
                <Button
                  key={option}
                  type="button"
                  size="sm"
                  variant={days === option ? "default" : "outline"}
                  aria-pressed={days === option}
                  className="px-3 text-sm tabular-nums"
                  onClick={() => onDaysChange(option)}
                >
                  {daysLabel(option)}
                </Button>
              ))}
            </div>
            {salesWindowDays !== null ? (
              <p className="text-[13px] text-[var(--muted-foreground)]">
                {pendingWindow ? (
                  <>
                    Leu {daysLabel(salesWindowDays)} de vendas · Metas pede{" "}
                    {daysLabel(configuredWindowDays)}: vale no próximo Atualizar
                  </>
                ) : (
                  <>
                    Leu {daysLabel(salesWindowDays)} de vendas ·{" "}
                    {canReadMore ? "para prazos maiores, ajuste em" : "ajuste em"}{" "}
                    <button
                      type="button"
                      onClick={onOpenTargets}
                      className="cursor-pointer font-medium text-[var(--primary)] underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                    >
                      Metas
                    </button>
                  </>
                )}
              </p>
            ) : null}
          </div>

          {rows.length === 0 ? (
            <p className="border-t border-[var(--border)] px-4 py-6 text-center text-sm text-[var(--muted-foreground)] sm:px-5">
              Nenhum anúncio ativo sem venda em {daysLabel(days)} neste segmento.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {rows.map((row) => (
                <StaleRow
                  key={row.id}
                  row={row}
                  handlers={handlers}
                  showSegment={showSegment}
                  timeZone={timeZone}
                />
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
