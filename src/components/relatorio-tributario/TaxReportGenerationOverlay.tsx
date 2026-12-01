"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { BlockingOverlay, BlockingOverlayProgress } from "@/components/ui/blocking-overlay";
import { cn } from "@/lib/utils";

export type TaxReportProgressState = {
  phase: "orders" | "billing" | "compute" | "save" | "done" | "error";
  message: string;
  current?: number;
  total?: number;
};

const PHASES: Array<{ id: TaxReportProgressState["phase"]; label: string }> = [
  { id: "orders", label: "Pedidos ML" },
  { id: "billing", label: "Dados fiscais" },
  { id: "compute", label: "Cálculo" },
  { id: "save", label: "Salvando" },
  { id: "done", label: "Concluído" },
];

function phaseIndex(phase: TaxReportProgressState["phase"]): number {
  if (phase === "orders") return 0;
  if (phase === "billing") return 1;
  if (phase === "compute") return 2;
  if (phase === "save") return 3;
  return 4;
}

function progressPercent(progress: TaxReportProgressState): number {
  if (progress.phase === "done") return 100;
  if (progress.phase === "save") return 92;
  if (
    progress.phase === "compute" &&
    progress.total != null &&
    progress.total > 0 &&
    progress.current != null
  ) {
    return 45 + Math.round((progress.current / progress.total) * 45);
  }
  // Antes do contador de vendas: tem que ser o início da faixa (45), senão a
  // barra recua quando o contador começa.
  if (progress.phase === "compute") return 45;
  if (
    progress.phase === "billing" &&
    progress.total != null &&
    progress.total > 0 &&
    progress.current != null
  ) {
    return 10 + Math.round((progress.current / progress.total) * 35);
  }
  if (progress.phase === "orders") return 8;
  return 50;
}

const SAVE_HINT_AFTER_SECONDS = 5;

function formatElapsed(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
}

/**
 * Gravar um mês com muitas vendas leva tempo e o servidor não tem como reportar
 * andamento no meio. Montado só durante "Salvando", então o contador nasce
 * zerado e a mensagem só aparece se a espera for perceptível.
 */
function SaveElapsedHint() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds((current) => current + 1), 1000);
    return () => clearInterval(id);
  }, []);
  if (seconds < SAVE_HINT_AFTER_SECONDS) return null;
  return (
    <p className="mt-2 text-xs tabular-nums text-[var(--muted-foreground)]">
      Salvando há {formatElapsed(seconds)}. Meses com muitas vendas demoram mais.
      Mantenha esta aba aberta.
    </p>
  );
}

/**
 * Bloqueia a tela enquanto o relatório é gerado (busca os pedidos no ML, pode
 * levar minutos), com as etapas e o andamento — o usuário vê o que está
 * acontecendo e não sai da tela no meio.
 */
export function TaxReportGenerationOverlay({
  progress,
  title = "Gerando relatório tributário",
  note,
  onCancel,
}: {
  progress: TaxReportProgressState;
  title?: string;
  /** Explicação curta do que acontece no fim (ex.: o DRE acompanha). */
  note?: string;
  /** Interrompe a geração — nada é gravado antes da etapa "Salvando". */
  onCancel?: () => void;
}) {
  const activeIndex = phaseIndex(progress.phase);
  const percent = progressPercent(progress);
  const showCounter =
    (progress.phase === "billing" || progress.phase === "compute") &&
    progress.total != null &&
    progress.total > 0 &&
    progress.current != null;

  return (
    <BlockingOverlay
      title={title}
      description={progress.message}
      footer={
        <>
          <div className="mt-5">
            <BlockingOverlayProgress
              percent={percent}
              pulse={progress.phase === "save"}
              label={
                showCounter
                  ? `${progress.current} de ${progress.total} ${progress.phase === "billing" ? "pedidos" : "vendas"}`
                  : undefined
              }
            />
            {progress.phase === "save" ? <SaveElapsedHint /> : null}
          </div>

          <ol className="mt-5 space-y-2">
            {PHASES.map((step, index) => {
              const done = index < activeIndex || progress.phase === "done";
              const active =
                index === activeIndex &&
                progress.phase !== "done" &&
                progress.phase !== "error";
              return (
                <li
                  key={step.id}
                  className={cn(
                    "flex items-center gap-2 text-xs",
                    done && "text-emerald-700",
                    active && "font-medium text-[var(--foreground)]",
                    !done && !active && "text-[var(--muted-foreground)]",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold",
                      done && "border-emerald-300 bg-emerald-50",
                      active && "border-[var(--primary)] bg-[var(--primary)]/10",
                      !done && !active && "border-[var(--border)]",
                    )}
                  >
                    {done ? "✓" : index + 1}
                  </span>
                  {step.label}
                </li>
              );
            })}
          </ol>
          {note ? (
            <p className="mt-4 text-xs leading-relaxed text-[var(--muted-foreground)]">
              {note}
            </p>
          ) : null}
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={progress.phase === "save" || progress.phase === "done"}
              onClick={onCancel}
            >
              Cancelar
            </Button>
          ) : null}
        </>
      }
    />
  );
}

/**
 * Bloqueia a tela durante as ações curtas (recálculo com as vendas salvas,
 * atualização do imposto do DRE): alguns segundos, só no banco — mas o usuário
 * precisa ver que está rodando e não pode mexer no mês no meio.
 */
export function TaxActionOverlay({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return <BlockingOverlay title={title} description={message} />;
}
