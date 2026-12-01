"use client";

import type { RefObject } from "react";
import { Button } from "@/components/ui/button";
import { TutorialText } from "@/components/tutorials/TutorialText";
import type { TutorialStep } from "@/lib/tutorials/tutorial-types";

/** O conteúdo de um passo: parte do tour, progresso, título, texto, exemplo, regra e botões. */
export function TutorialStepCard({
  step,
  tutorialTitle,
  index,
  total,
  titleId,
  primaryRef,
  onNext,
  onBack,
  onSkip,
}: {
  step: TutorialStep;
  tutorialTitle: string;
  index: number;
  total: number;
  titleId: string;
  primaryRef: RefObject<HTMLButtonElement | null>;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const progress = Math.round(((index + 1) / total) * 100);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 text-xs text-[var(--muted-foreground)]">
        <span className="truncate font-medium uppercase tracking-wide">{step.section ?? tutorialTitle}</span>
        <span className="shrink-0 tabular-nums">
          Passo {index + 1} de {total}
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-[var(--muted)]" aria-hidden>
        <div
          className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${progress}%` }}
        />
      </div>

      <h2 id={titleId} className="text-base font-semibold leading-snug text-[var(--foreground)]">
        {step.title}
      </h2>
      <div className="space-y-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
        {step.body.map((paragraph) => (
          <p key={paragraph}>
            <TutorialText text={paragraph} />
          </p>
        ))}
      </div>

      {step.example ? (
        <div className="rounded-lg bg-[var(--muted)] px-3 py-2.5 text-xs leading-relaxed text-[var(--muted-foreground)]">
          <p className="mb-0.5 font-semibold text-[var(--foreground)]">Exemplo</p>
          <p>
            <TutorialText text={step.example} />
          </p>
        </div>
      ) : null}
      {step.rule ? (
        <div className="rounded-lg border-l-2 border-[var(--primary)] bg-[var(--accent)] px-3 py-2.5 text-xs leading-relaxed text-[var(--accent-foreground)]">
          <p className="mb-0.5 font-semibold">Regra</p>
          <p>
            <TutorialText text={step.rule} />
          </p>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2 pt-1">
        <Button variant="ghost" size="sm" onClick={onSkip}>
          {isFirst ? "Agora não" : "Pular tour"}
        </Button>
        <div className="flex gap-2">
          {!isFirst ? (
            <Button variant="outline" size="sm" onClick={onBack}>
              Voltar
            </Button>
          ) : null}
          <Button ref={primaryRef} size="sm" onClick={onNext}>
            {isFirst ? "Começar" : isLast ? "Concluir" : "Próximo"}
          </Button>
        </div>
      </div>
    </div>
  );
}
