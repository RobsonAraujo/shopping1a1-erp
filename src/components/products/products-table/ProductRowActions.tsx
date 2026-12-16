"use client";

import { MoreHorizontal, Power, PowerOff, RefreshCw, Trash2 } from "lucide-react";
import {
  ActionMenu,
  ActionMenuItem,
  ActionMenuSeparator,
} from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import type { ProductView } from "@/lib/products/product-data";

/**
 * "Editar" à vista e o resto no "⋯". Remover fica no fim do menu, separado,
 * para não ser tão fácil quanto editar.
 */
export function ProductRowActions({
  product,
  syncing,
  onEdit,
  onSyncSku,
  onToggleActive,
  onDelete,
}: {
  product: Pick<ProductView, "mlItemId" | "sku" | "active">;
  /** Sincronização do SKU deste produto em andamento. */
  syncing: boolean;
  onEdit: () => void;
  onSyncSku: () => void;
  onToggleActive: () => void;
  onDelete: () => void;
}) {
  const label = product.sku ?? product.mlItemId;
  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="text-[var(--primary)]"
        aria-label={`Editar ${label}`}
        onClick={onEdit}
      >
        Editar
      </Button>
      <ActionMenu
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Mais ações de ${label}`}
          >
            {syncing ? (
              <RefreshCw className="animate-spin" aria-hidden />
            ) : (
              <MoreHorizontal aria-hidden />
            )}
          </Button>
        }
      >
        <ActionMenuItem
          icon={RefreshCw}
          label={syncing ? "Sincronizando o SKU…" : "Sincronizar SKU"}
          description="Lê de novo o SKU deste anúncio no Mercado Livre."
          disabled={syncing}
          onSelect={onSyncSku}
        />
        <ActionMenuItem
          icon={product.active ? PowerOff : Power}
          label={product.active ? "Desativar produto" : "Ativar produto"}
          description={
            product.active
              ? "Some das telas do dia a dia. O histórico continua nos relatórios."
              : "Volta para as telas do dia a dia."
          }
          onSelect={onToggleActive}
        />
        <ActionMenuSeparator />
        <ActionMenuItem
          icon={Trash2}
          label="Remover cadastro…"
          description="Apaga custo e dados fiscais. O anúncio no Mercado Livre não muda."
          destructive
          onSelect={onDelete}
        />
      </ActionMenu>
    </div>
  );
}
