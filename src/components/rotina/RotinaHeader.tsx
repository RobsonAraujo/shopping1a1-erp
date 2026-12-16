"use client";

import { BellRing, CheckCircle2, Info, RefreshCw, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ActionSummary } from "@/lib/rotina/view/view-summary";
import { STATUS_PILL_CLASS, STATUS_TEXT_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Cabeçalho do dia: título, data, Metas e Atualizar; embaixo, uma linha de
 * progresso ("7 de 28 tratadas hoje") e de quando são os números. Avisa quando
 * ainda não atualizou hoje (o "hoje" é o de São Paulo, como o resto da página).
 */
export function RotinaHeader({
  todayLabel,
  summary,
  updatedToday,
  lastCompleteRunLabel,
  onRefresh,
  onOpenTargets,
  busy,
}: {
  todayLabel: string;
  summary: ActionSummary;
  updatedToday: boolean;
  lastCompleteRunLabel: string | null;
  onRefresh: () => void;
  onOpenTargets: () => void;
  busy: boolean;
}) {
  const handled = summary.handledToday;
  const totalToday = summary.active + handled;
  const percent = totalToday > 0 ? Math.round((handled / totalToday) * 100) : 0;
  const dayComplete = summary.active === 0 && handled > 0;
  const breakdown = [
    plural(summary.doneToday, "feita", "feitas"),
    plural(summary.snoozedToday, "adiada", "adiadas"),
    plural(summary.dismissedToday, "ignorada", "ignoradas"),
  ].join(" · ");
  const label = todayLabel.charAt(0).toUpperCase() + todayLabel.slice(1);

  return (
    <header className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Ações do dia
          </h1>
          <p className="mt-1 text-[15px] text-[var(--muted-foreground)]">{label}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" onClick={onOpenTargets} disabled={busy} className="flex-1 sm:flex-none">
            <Target aria-hidden />
            Metas
          </Button>
          <Button onClick={onRefresh} disabled={busy} className="relative flex-1 font-semibold sm:flex-none">
            <RefreshCw aria-hidden />
            Atualizar
            {!updatedToday ? (
              <>
                <span
                  className={cn(
                    "absolute -right-1 -top-1 size-3 rounded-full border-2 border-[var(--background)]",
                    STATUS_PILL_CLASS.warning.dot,
                  )}
                  aria-hidden
                />
                <span className="sr-only"> (ainda não atualizado hoje)</span>
              </>
            ) : null}
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]">
        <div className="space-y-2.5 px-5 py-4">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="text-[15px] font-semibold tabular-nums text-[var(--foreground)]">
              {dayComplete ? (
                <span className={cn("inline-flex items-center gap-1.5", STATUS_TEXT_CLASS.ok)}>
                  <CheckCircle2 className="size-4 self-center" aria-hidden />
                  Dia concluído: {handled} de {totalToday} tratadas
                </span>
              ) : totalToday === 0 ? (
                "Nenhuma ação para hoje"
              ) : (
                `${handled} de ${totalToday} tratadas hoje`
              )}
            </span>
            {handled > 0 ? (
              <span className="text-sm tabular-nums text-[var(--muted-foreground)]">{breakdown}</span>
            ) : null}
            {summary.newToday > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-[var(--muted-foreground)]">
                <span className={cn("size-2 rounded-full", STATUS_PILL_CLASS.warning.dot)} aria-hidden />
                {plural(summary.newToday, "nova hoje", "novas hoje")}
              </span>
            ) : null}
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--muted)]"
            role="progressbar"
            aria-label="Ações tratadas hoje"
            aria-valuemin={0}
            aria-valuemax={Math.max(totalToday, 1)}
            aria-valuenow={handled}
            aria-valuetext={`${handled} de ${totalToday} ações tratadas`}
          >
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
          {updatedToday ? (
            <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-[var(--muted-foreground)]">
              Atualizado {lastCompleteRunLabel} ·
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex cursor-pointer items-center gap-1 rounded underline underline-offset-4 hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  >
                    <Info className="size-3.5" aria-hidden />o que é atualizado
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  Margem, preço mínimo, ADS e promoções saem do Atualizar. O status do
                  catálogo é lido sozinho, sem precisar atualizar.
                </TooltipContent>
              </Tooltip>
            </p>
          ) : null}
        </div>

        {updatedToday ? null : (
          <div
            role="status"
            className="flex flex-col gap-3 border-t border-amber-200/80 bg-amber-50 px-5 py-3.5 sm:flex-row sm:items-center"
          >
            <span className="hidden size-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 sm:flex">
              <BellRing className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-amber-950">
                {lastCompleteRunLabel
                  ? "Você ainda não atualizou hoje"
                  : "Seus anúncios ainda não foram lidos"}
              </p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-amber-900/85">
                {lastCompleteRunLabel
                  ? `Margem, ADS e promoções são de ${lastCompleteRunLabel}. Atualize pelo menos uma vez por dia para a lista refletir o dia de hoje.`
                  : "A primeira atualização leva alguns minutos; o catálogo já aparece abaixo."}
              </p>
            </div>
            <Button onClick={onRefresh} disabled={busy} className="shrink-0">
              <RefreshCw aria-hidden />
              Atualizar agora
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
