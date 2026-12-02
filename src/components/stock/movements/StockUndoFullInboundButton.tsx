"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
import { readApiError } from "@/lib/api/api-client-error";
import { formatUnits } from "@/components/stock/stock-format";

/**
 * "Desfazer" de uma entrada automática no Full: para quando a subida do Full
 * não veio do galpão (ex.: devolução de cliente que voltou direto para o Full).
 */
export function StockUndoFullInboundButton({ movementId, units }: { movementId: string; units: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function undo() {
    setBusy(true);
    try {
      const res = await fetch(`/api/stock/movements/${movementId}/undo`, { method: "POST" });
      if (!res.ok) {
        toast.error(await readApiError(res, "stock_action_failed"));
        return;
      }
      toast.success(`Desfeito: ${formatUnits(units)} un voltaram para o Total no galpão.`);
      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setOpen(true)}>
        Desfazer
      </Button>
      <AlertDialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desfazer esta entrada no Full?</AlertDialogTitle>
            <AlertDialogDescription>
              As {formatUnits(units)} un voltam para o Total no galpão. Use quando a subida do Full não veio do seu
              galpão, por exemplo uma devolução de cliente que voltou direto para o Full.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel>
            <Button onClick={() => void undo()} disabled={busy}>
              {busy ? "Desfazendo…" : "Desfazer"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
