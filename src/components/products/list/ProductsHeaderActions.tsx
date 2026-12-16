"use client";

import { Boxes, ChevronDown, Download, ListPlus, Plus, RefreshCw } from "lucide-react";
import {
  ActionMenu,
  ActionMenuItem,
  ActionMenuSeparator,
} from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";

/** Ações do topo de Meus Produtos: só "Novo produto" é primária; as de
 *  importação ficam juntas num menu, cada uma dizendo o que faz. */
export function ProductsHeaderActions({
  loading,
  importing,
  syncingAllSkus,
  onOpenKits,
  onImportNext,
  onImportAll,
  onSyncAllSkus,
  onNewProduct,
}: {
  loading: boolean;
  importing: boolean;
  syncingAllSkus: boolean;
  onOpenKits: () => void;
  onImportNext: () => void;
  onImportAll: () => void;
  onSyncAllSkus: () => void;
  onNewProduct: () => void;
}) {
  const busy = importing || syncingAllSkus;
  return (
    <>
      <Button type="button" variant="outline" onClick={onOpenKits}>
        <Boxes aria-hidden />
        Kits sem SKU
      </Button>
      <ActionMenu
        trigger={
          <Button type="button" variant="outline">
            {busy ? (
              <RefreshCw className="animate-spin" aria-hidden />
            ) : (
              <Download aria-hidden />
            )}
            {importing ? "Importando…" : syncingAllSkus ? "Sincronizando…" : "Importar"}
            <ChevronDown className="opacity-60" aria-hidden />
          </Button>
        }
        className="w-72"
      >
        <ActionMenuItem
          icon={ListPlus}
          label="Importar o próximo anúncio"
          description="Abre o cadastro do próximo anúncio que ainda não tem custo."
          disabled={loading || importing}
          onSelect={onImportNext}
        />
        <ActionMenuItem
          icon={Download}
          label="Importar todos os anúncios"
          description="Cria o cadastro dos que faltam, com custo pendente para você preencher."
          onSelect={onImportAll}
        />
        <ActionMenuSeparator />
        <ActionMenuItem
          icon={RefreshCw}
          label="Sincronizar SKUs"
          description="Lê de novo o SKU de cada anúncio no Mercado Livre."
          disabled={loading || syncingAllSkus}
          onSelect={onSyncAllSkus}
        />
      </ActionMenu>
      <Button type="button" onClick={onNewProduct}>
        <Plus aria-hidden />
        Novo produto
      </Button>
    </>
  );
}
