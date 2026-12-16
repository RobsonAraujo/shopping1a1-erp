"use client";

import { Badge } from "@/components/ui/badge";
import { ItemPageLink } from "@/components/shared/listings/ItemPageLink";
import { ListingOptionChips } from "@/components/products/ListingOptionChips";
import { ProductThumbnail } from "@/components/products/ProductThumbnail";
import type { ListingOptionChip } from "@/lib/products/listing-groups/listing-option-label";
import type { ProductView } from "@/lib/products/product-data";

/**
 * Quem é o produto: miniatura, SKU (abre a página do anúncio), título do
 * anúncio numa linha, selos de estado e as opções de venda.
 */
export function ProductIdentity({
  product,
  thumbnailSize,
  removingOptionId,
  onRemoveDuplicateOption,
}: {
  product: ProductView;
  thumbnailSize: number;
  removingOptionId?: string | null;
  onRemoveDuplicateOption?: (product: ProductView, option: ListingOptionChip) => void;
}) {
  const label = product.sku ?? product.mlItemId;
  return (
    <div className="flex min-w-0 items-start gap-3">
      <ItemPageLink
        mlItemId={product.mlItemId}
        tabIndex={-1}
        aria-hidden
        className="shrink-0"
      >
        <ProductThumbnail src={product.imageUrl} alt={label} size={thumbnailSize} />
      </ItemPageLink>
      <div className="min-w-0">
        <ItemPageLink
          mlItemId={product.mlItemId}
          title="Abrir a página do anúncio"
          className="font-semibold text-[var(--foreground)]"
        >
          {label}
        </ItemPageLink>
        {product.title ? (
          <p
            className="max-w-[22rem] truncate text-xs text-[var(--muted-foreground)]"
            title={product.title}
          >
            {product.title}
          </p>
        ) : null}
        {!product.active || product.needsCostReview ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {product.needsCostReview ? (
              <Badge variant="warning" dot className="text-[10px]">
                Custo pendente
              </Badge>
            ) : null}
            {!product.active ? (
              <Badge variant="muted" dot className="text-[10px]">
                Inativo
              </Badge>
            ) : null}
          </div>
        ) : null}
        <ListingOptionChips
          options={product.options}
          removingId={removingOptionId}
          onRemoveDuplicate={
            onRemoveDuplicateOption
              ? (option) => onRemoveDuplicateOption(product, option)
              : undefined
          }
        />
      </div>
    </div>
  );
}
