"use client";

import { ChevronRight } from "lucide-react";
import { RotinaThumb } from "@/components/rotina/RotinaThumb";
import { RULE_ICON_CLASS, RULE_VISUALS, STATUS_PILL_CLASS } from "@/components/rotina/rule-visuals";
import { ROTINA_RULES, type RotinaRuleKey } from "@/lib/rotina/rules/rule-registry";
import { cn } from "@/lib/utils";

const PREVIEW_THUMBS = 4;

/**
 * Cabeçalho de um grupo da lista do dia (uma tarefa): abre e fecha. Fechado,
 * mostra em quem a tarefa cai ("Kit Facas, Panela Inox e mais 3") e as fotos.
 */
export function RotinaGroupHeader({
  rule,
  count,
  fresh = 0,
  preview,
  thumbs,
  open,
  onToggle,
  panelId,
}: {
  rule: RotinaRuleKey;
  count: number;
  /** Quantas entraram hoje. */
  fresh?: number;
  /** Texto do grupo fechado. */
  preview: string;
  thumbs: readonly { id: string; src: string | null }[];
  open: boolean;
  onToggle: () => void;
  panelId: string;
}) {
  const visual = RULE_VISUALS[rule];
  const Icon = visual.icon;
  const shown = thumbs.slice(0, PREVIEW_THUMBS);
  const extra = thumbs.length - shown.length;
  return (
    <h3>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="flex w-full cursor-pointer items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-[var(--muted)]/40 focus-visible:bg-[var(--muted)]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)] sm:px-5"
      >
        <ChevronRight
          className={cn(
            "size-[18px] shrink-0 text-[var(--muted-foreground)] transition-transform duration-200",
            open && "rotate-90",
          )}
          aria-hidden
        />
        <span
          className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", RULE_ICON_CLASS)}
        >
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="text-base font-semibold text-[var(--foreground)]">
              {ROTINA_RULES[rule].taskLabel}
            </span>
            {visual.taskHint ? (
              <span className="text-sm font-normal text-[var(--muted-foreground)]">
                ({visual.taskHint})
              </span>
            ) : null}
            <span className="rounded-full bg-[var(--muted)] px-2 py-0.5 text-[13px] font-semibold tabular-nums text-[var(--foreground)]/80">
              {count}
            </span>
            {fresh > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-normal text-[var(--muted-foreground)]">
                <span className={cn("size-2 rounded-full", STATUS_PILL_CLASS.warning.dot)} aria-hidden />
                {fresh} {fresh === 1 ? "novo hoje" : "novos hoje"}
              </span>
            ) : null}
          </span>
          {!open ? (
            <span className="mt-0.5 block truncate text-sm font-normal text-[var(--muted-foreground)]">
              {preview}
            </span>
          ) : null}
        </span>
        {!open && shown.length > 0 ? (
          <span className="hidden shrink-0 items-center sm:flex" aria-hidden>
            {shown.map((thumb, index) => (
              <RotinaThumb
                key={thumb.id}
                src={thumb.src}
                size={32}
                className={cn("size-8 rounded-full border-2 border-[var(--card)]", index > 0 && "-ml-2.5")}
              />
            ))}
            {extra > 0 ? (
              <span className="-ml-2.5 flex size-8 items-center justify-center rounded-full border-2 border-[var(--card)] bg-[var(--muted)] text-xs font-semibold tabular-nums text-[var(--muted-foreground)]">
                +{extra}
              </span>
            ) : null}
          </span>
        ) : null}
      </button>
    </h3>
  );
}
