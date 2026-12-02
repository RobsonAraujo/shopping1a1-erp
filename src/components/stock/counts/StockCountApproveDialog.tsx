"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { UserFeedback } from "@/components/ui/user-feedback";
import { useApiResource } from "@/hooks/use-api-resource";
import { useBeforeUnloadGuard } from "@/hooks/use-before-unload-guard";
import { readApiError } from "@/lib/api/api-client-error";
import { formatMoneyBRL } from "@/lib/format-money";
import type { CountApprovalLine, CountApprovalPlan } from "@/lib/stock/counts/stock-count-approval";
import { StockBlockingOverlay } from "@/components/stock/sync/StockBlockingOverlay";
import { formatSignedUnits, formatTime, formatUnits } from "@/components/stock/stock-format";
import { cn } from "@/lib/utils";

function names(lines: CountApprovalLine[]): string {
  const shown = lines.slice(0, 3).map((l) => l.title);
  return lines.length > 3 ? `${shown.join(", ")} e mais ${lines.length - 3}` : shown.join(", ");
}

/**
 * Confirmação da aprovação: busca a prévia no servidor (sincroniza as vendas e
 * acerta cada produto pela hora da contagem) e mostra os ajustes finais antes
 * de gravar. Monte só quando abrir: cada abertura busca a prévia de novo.
 */
export function StockCountApproveDialog({
  countId,
  onClose,
}: {
  countId: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const [approving, setApproving] = useState(false);
  useBeforeUnloadGuard(approving);
  const preview = useApiResource<CountApprovalPlan>(`/api/stock/counts/${countId}/preview?rodada=${round}`, {
    fallbackError: "stock_action_failed",
  });
  const plan = preview.loading ? null : preview.data;

  const adjusted = plan?.lines.filter((l) => l.adjustment !== 0) ?? [];
  let missing = 0;
  let surplus = 0;
  let value = 0;
  for (const l of adjusted) {
    if (l.adjustment < 0) missing += -l.adjustment;
    else surplus += l.adjustment;
    value += l.adjustment * (l.unitCost ?? 0);
  }
  const settledByTime = plan?.lines.filter((l) => l.adjustment !== l.openingAdjustment) ?? [];
  const belowDeposit = plan?.lines.filter((l) => l.depositNow != null && l.ownAfter < l.depositNow) ?? [];
  const launchedAfter = plan?.lines.filter((l) => l.otherMovementsAfterCount > 0) ?? [];

  async function approve() {
    setApproving(true);
    try {
      const res = await fetch(`/api/stock/counts/${countId}/approve`, { method: "POST" });
      if (!res.ok) {
        toast.error(await readApiError(res, "stock_action_failed"));
        return;
      }
      const json = (await res.json()) as { adjusted: number };
      toast.success(
        json.adjusted > 0
          ? `Inventário aprovado: ${json.adjusted} produto${json.adjusted === 1 ? "" : "s"} ajustado${json.adjusted === 1 ? "" : "s"}.`
          : "Inventário aprovado: tudo bateu.",
      );
      onClose();
      router.refresh();
    } finally {
      setApproving(false);
    }
  }

  return (
    <>
      <AlertDialog open onOpenChange={(open) => !open && !approving && onClose()}>
        <AlertDialogContent className="sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Aprovar o inventário?</AlertDialogTitle>
            <AlertDialogDescription>
              Cada produto é acertado pela hora em que foi contado: o que saiu do galpão antes da contagem não desconta
              de novo. Os não contados ficam como estão, e o inventário fica travado como registro.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {preview.loading ? (
            <p className="flex items-center gap-2 py-6 text-sm text-[var(--muted-foreground)]">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Conferindo as vendas do período…
            </p>
          ) : preview.error ? (
            <UserFeedback tone="error" title="Não foi possível preparar a aprovação">
              {preview.error}
            </UserFeedback>
          ) : plan ? (
            <div className="space-y-3 text-sm">
              <p className="font-medium text-[var(--foreground)]">
                {adjusted.length === 0
                  ? "Tudo bateu: nenhum ajuste."
                  : `${adjusted.length} produto${adjusted.length === 1 ? "" : "s"} com diferença: −${formatUnits(missing)} / +${formatUnits(surplus)} un (${formatMoneyBRL(value)}).`}
              </p>
              {adjusted.length > 0 ? (
                <ul className="max-h-56 divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)]">
                  {adjusted.map((l) => (
                    <li key={l.stockItemId} className="flex items-start justify-between gap-3 px-3 py-2">
                      <span className="min-w-0">
                        <span className="line-clamp-1 font-medium">{l.title}</span>
                        <span className="block text-xs text-[var(--muted-foreground)]">
                          contado {formatUnits(l.countedQty)} · esperado {formatUnits(l.expectedAtCount)}
                          {l.countedAtKnown ? ` às ${formatTime(l.countedAt)}` : " (abertura)"}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "shrink-0 font-semibold tabular-nums",
                          l.adjustment < 0 ? "text-[var(--destructive)]" : "text-[var(--foreground)]",
                        )}
                      >
                        {formatSignedUnits(l.adjustment)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {settledByTime.length > 0 ? (
                <p className="text-xs text-[var(--muted-foreground)]">
                  {settledByTime.length} produto{settledByTime.length === 1 ? "" : "s"} acertado
                  {settledByTime.length === 1 ? "" : "s"} pela hora da contagem ({names(settledByTime)}): venda que já
                  tinha saído não desconta de novo, e a que saiu depois baixa normalmente.
                </p>
              ) : null}
              {belowDeposit.length > 0 ? (
                <UserFeedback tone="warning" title="Galpão abaixo do Depósito Flex/Agência">
                  {names(belowDeposit)}: o Mercado Livre anuncia no depósito mais do que vai ficar no galpão. Baixe o
                  depósito no Mercado Livre para não vender sem ter.
                </UserFeedback>
              ) : null}
              {launchedAfter.length > 0 ? (
                <p className="text-xs text-[var(--muted-foreground)]">
                  Entrada ou ajuste lançado depois da contagem em {names(launchedAfter)}: se a mercadoria já estava
                  na prateleira quando você contou, ela já está no contado.
                </p>
              ) : null}
              {plan.lines.every((l) => !l.inTransitQty) ? (
                <p className="text-xs text-[var(--muted-foreground)]">
                  Já despachou mercadoria para o Full e o Mercado Livre ainda não recebeu? Ela não está na prateleira,
                  mas ainda conta no galpão: informe em &quot;A caminho do Full&quot; antes de aprovar, senão ela sai
                  duas vezes (agora e quando o Full receber).
                </p>
              ) : null}
              {plan.unreadShipments > 0 ? (
                <p className="text-xs text-[var(--muted-foreground)]">
                  Não deu para ler {plan.unreadShipments} envio{plan.unreadShipments === 1 ? "" : "s"} no Mercado
                  Livre: essas vendas contam como já saídas da prateleira.
                </p>
              ) : null}
            </div>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={approving}>Voltar</AlertDialogCancel>
            {preview.error ? (
              <Button variant="outline" onClick={() => setRound((r) => r + 1)}>
                Tentar de novo
              </Button>
            ) : null}
            <Button onClick={() => void approve()} disabled={!plan || approving || plan.lines.length === 0}>
              {approving ? "Aprovando…" : "Aprovar"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {approving ? (
        <StockBlockingOverlay
          title="Aprovando o inventário"
          message="Conferindo as vendas e gravando os ajustes no estoque…"
        />
      ) : null}
    </>
  );
}
