"use client";

import { Button } from "@/components/ui/button";
import { BlockingOverlay, BlockingOverlayProgress } from "@/components/ui/blocking-overlay";

/**
 * Tela de bloqueio das ações longas do estoque (ativação na primeira
 * visita, sincronizar), no mesmo formato do sync do DRE: título, etapa, barra de
 * progresso e cancelar. Fechar a aba pede confirmação (quem usa chama
 * `useBeforeUnloadGuard`).
 */
export function StockBlockingOverlay({
  title,
  message,
  note,
  done,
  total,
  onCancel,
}: {
  title: string;
  message: string;
  /** Linha extra, discreta, abaixo do progresso. */
  note?: string;
  done?: number;
  total?: number;
  onCancel?: () => void;
}) {
  const pct = total && total > 0 && done != null ? Math.min(100, Math.round((done / total) * 100)) : null;

  return (
    <BlockingOverlay
      title={title}
      description={message}
      footer={
        onCancel ? (
          <div className="mt-4 flex justify-end">
            <Button variant="outline" size="sm" onClick={onCancel}>
              Parar
            </Button>
          </div>
        ) : null
      }
    >
      {pct != null ? (
        <BlockingOverlayProgress
          className="mt-3"
          percent={pct}
          label={`${done} de ${total} produtos · ${pct}%`}
        />
      ) : null}
      {note ? <p className="mt-3 text-xs text-[var(--muted-foreground)]">{note}</p> : null}
      <p className="mt-3 text-xs text-[var(--muted-foreground)]">
        Não feche esta aba até terminar.
      </p>
    </BlockingOverlay>
  );
}
