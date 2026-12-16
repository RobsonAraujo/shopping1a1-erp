"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import {
  listingOptionLabel,
  type ListingOptionChip,
} from "@/lib/products/listing-groups/listing-option-label";
import { cn } from "@/lib/utils";
import { itemPageHref } from "@/lib/items/item-page-href";

/**
 * Etiquetas das opções de venda de um produto (o mesmo padrão do Estoque):
 * uma por anúncio, o principal primeiro. Some quando o produto tem um
 * anúncio só. Cadastro duplicado (uma opção que também foi cadastrada como
 * produto) aparece marcado, com o botão de remover quando a tela permite.
 */
export function ListingOptionChips({
  options,
  onRemoveDuplicate,
  removingId,
  className,
}: {
  options: readonly ListingOptionChip[] | undefined;
  onRemoveDuplicate?: (option: ListingOptionChip) => void;
  removingId?: string | null;
  className?: string;
}) {
  if (!options || options.length <= 1) return null;
  return (
    <div className={cn("mt-1 flex flex-wrap items-center gap-1", className)}>
      <span
        className="cursor-help text-[10px] text-[var(--muted-foreground)]"
        title="O mesmo produto anunciado em mais de uma opção (Clássico, Premium…). O cadastro, o estoque e as vendas valem para o produto; preço e tarifa continuam de cada anúncio."
      >
        Opções de venda:
      </span>
      {options.map((option) => {
        const duplicate = Boolean(option.registered && !option.isPrincipal);
        return (
          <span key={option.mlItemId} className="inline-flex items-center gap-1">
            <Link href={itemPageHref(option.mlItemId)} title={option.mlItemId}>
              <Badge
                variant={option.isPrincipal ? "outline" : "muted"}
                className="px-1.5 py-0 text-[10px] font-normal hover:bg-[var(--accent)]"
              >
                {listingOptionLabel(option, options)} · {option.mlItemId}
              </Badge>
            </Link>
            {duplicate ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-[var(--muted-foreground)]">
                cadastro duplicado
                {onRemoveDuplicate ? (
                  <button
                    type="button"
                    className="font-medium text-[var(--primary)] underline underline-offset-2 disabled:opacity-50"
                    disabled={removingId === option.mlItemId}
                    onClick={() => onRemoveDuplicate(option)}
                  >
                    {removingId === option.mlItemId ? "removendo…" : "remover"}
                  </button>
                ) : null}
              </span>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

