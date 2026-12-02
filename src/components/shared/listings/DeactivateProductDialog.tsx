"use client";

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

/**
 * Confirmação de "Desativar produto" (flag `Product.active` da Maipo), usada
 * em Produtos e no Kanban do Full. Fica aberta enquanto `pending`; quem chama
 * fecha (`product = null`) quando a escrita termina.
 */
export function DeactivateProductDialog({
  product,
  pending = false,
  onConfirm,
  onCancel,
}: {
  /** `label`: SKU ou, sem SKU, o MLB. `null` = fechado. */
  product: { mlItemId: string; label: string } | null;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AlertDialog
      open={product != null}
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Desativar produto?</AlertDialogTitle>
          <AlertDialogDescription>
            {product
              ? `"${product.label}" some das telas operacionais (Compras, Operações Full, Estoque e Relatório de Estoque, Alertas de PMA, quadro de Fornecedores). Continua aparecendo em Produtos e nos relatórios (DRE, Lucratividade, Relatório Tributário). O anúncio no Mercado Livre não muda, e dá para reativar em Produtos.`
              : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={(event) => {
              // Fica aberto até a escrita terminar; quem chama fecha.
              event.preventDefault();
              onConfirm();
            }}
          >
            {pending ? "Desativando…" : "Desativar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
