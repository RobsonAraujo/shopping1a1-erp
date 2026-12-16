"use client";

import { useState, type ReactNode } from "react";
import { Check, ChevronDown, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { RotinaActionView } from "@/lib/rotina/view/view";
import { cn } from "@/lib/utils";

export const SNOOZE_OPTIONS = [
  { days: 1, label: "Até amanhã" },
  { days: 3, label: "Por 3 dias" },
  { days: 7, label: "Por 7 dias" },
] as const;

export const MENU_ITEM_CLASS =
  "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] focus-visible:bg-[var(--muted)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

/** Um botão dentro do grupo: sem borda, canto ou "pulo" próprio. */
export const SEGMENT_CLASS =
  "h-11 rounded-none px-3 text-sm shadow-none active:scale-100 focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=open]:bg-[var(--accent)] data-[state=open]:text-[var(--foreground)] sm:h-10";

export type DecisionHandlers = {
  onDone: (action: RotinaActionView) => void;
  onSnooze: (action: RotinaActionView, days: number) => void;
  busy: boolean;
};

/**
 * Feito (ou Ciente) + Adiar num controle só; o "⋯" de cada linha entra como
 * `children`. Neutro de propósito: verde na tela é só estado ("está ok").
 */
export function RotinaDecisionGroup({
  action,
  handlers,
  children,
}: {
  action: RotinaActionView;
  handlers: DecisionHandlers;
  children?: ReactNode;
}) {
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  return (
    <div
      role="group"
      aria-label="Decidir esta ação"
      className="flex w-full divide-x divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--card)] sm:inline-flex sm:w-auto"
    >
      <Button
        size="sm"
        variant="ghost"
        onClick={() => handlers.onDone(action)}
        disabled={handlers.busy}
        className={cn(SEGMENT_CLASS, "flex-1 font-semibold text-[var(--foreground)] sm:flex-none")}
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
            className={cn(SEGMENT_CLASS, "flex-1 gap-1.5 text-[var(--foreground)]/80 sm:flex-none")}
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
