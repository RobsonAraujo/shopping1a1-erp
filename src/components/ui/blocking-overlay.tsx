"use client";

import { useId } from "react";
import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useIsClient } from "@/hooks/use-is-client";
import { cn } from "@/lib/utils";

/**
 * Tela de bloqueio das ações longas no servidor (sync do DRE, geração do
 * Tributário, Atualizar das Ações do dia, estoque, importação do Full): o que
 * está rodando, em que pé está e, se der, como parar. Fica num portal no
 * `body`, por cima de tudo. Quem usa chama `useBeforeUnloadGuard` para avisar
 * ao fechar a aba no meio.
 */
export function BlockingOverlay({
  title,
  description,
  children,
  footer,
}: {
  title: React.ReactNode;
  /** Logo abaixo do título; é o que o leitor de tela anuncia junto. */
  description?: React.ReactNode;
  /** Conteúdo na coluna do texto: progresso, aviso, botão. */
  children?: React.ReactNode;
  /** Conteúdo em largura total, abaixo do cabeçalho: etapas, ações. */
  footer?: React.ReactNode;
}) {
  const isClient = useIsClient();
  const titleId = useId();
  const descriptionId = useId();
  if (!isClient) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex h-[100dvh] w-screen items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      role="alertdialog"
      aria-modal="true"
      aria-busy="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
    >
      <Card className="w-full max-w-md p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <Loader2
            className="mt-0.5 size-5 shrink-0 animate-spin text-[var(--primary)]"
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <p id={titleId} className="text-sm font-semibold text-[var(--foreground)]">
              {title}
            </p>
            {description ? (
              <div id={descriptionId} className="mt-1 text-sm text-[var(--muted-foreground)]">
                {description}
              </div>
            ) : null}
            {children}
          </div>
        </div>
        {footer}
      </Card>
    </div>,
    document.body,
  );
}

/** Barra de andamento do `BlockingOverlay`, com o texto de contagem embaixo. */
export function BlockingOverlayProgress({
  percent,
  label,
  pulse = false,
  className,
}: {
  /** 0–100. */
  percent: number;
  label?: React.ReactNode;
  /** Pulsa a barra numa etapa sem contagem (ex.: "Salvando"). */
  pulse?: boolean;
  className?: string;
}) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div className={className}>
      <div
        className="h-2 overflow-hidden rounded-full bg-[var(--muted)]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(width)}
      >
        <div
          className={cn(
            "h-full rounded-full bg-[var(--primary)] transition-[width] duration-500 ease-out",
            pulse && "animate-pulse",
          )}
          style={{ width: `${width}%` }}
        />
      </div>
      {label ? (
        <p className="mt-1.5 text-xs tabular-nums text-[var(--muted-foreground)]">{label}</p>
      ) : null}
    </div>
  );
}
