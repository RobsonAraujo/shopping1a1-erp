"use client";

import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatTime, formatUnits } from "@/components/stock/stock-format";

export type RecountTarget = { title: string; counted: number; countedAt: string | null };

/**
 * Confirma o Recontar de uma linha: apaga a contagem e a hora, para a próxima
 * digitação marcar a hora nova. Pede confirmação porque a hora antiga não volta.
 */
export function StockCountRecountDialog({
  target,
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  target: RecountTarget | null;
  onCancel: () => void;
  /** Apaga no servidor; o pai fecha o diálogo quando der certo. */
  onConfirm: () => Promise<void>;
  /** Para onde vai o foco ao fechar (o campo da linha, depois de apagar). */
  onCloseAutoFocus: (event: Event) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog open={target != null} onOpenChange={(open) => !open && !busy && onCancel()}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Recontar este produto?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p className="font-medium text-[var(--foreground)]">{target?.title}</p>
              <p>
                Apaga o {formatUnits(target?.counted ?? 0)} contado
                {target?.countedAt ? ` às ${formatTime(target.countedAt)}` : ""}. Conte de novo e digite o número: a
                hora passa a ser a da nova contagem.
              </p>
              <p>Só digitou errado? Não precisa recontar: troque o número, e a hora continua.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            onClick={(e) => {
              // Fica aberto até a resposta: o botão mostra o andamento.
              e.preventDefault();
              void confirm();
            }}
          >
            {busy ? "Apagando…" : "Apagar e recontar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
