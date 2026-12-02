import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Calculator, ExternalLink, ImageOff } from "lucide-react";
import { StatusPill } from "@/components/shared/metrics/StatusPill";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { bestItemImageUrl, mlImageUrlForSize } from "@/lib/mercadolibre/listings/item-image";
import { getItemSku } from "@/lib/mercadolibre/listings/item-sku";
import type { ItemBody } from "@/lib/mercadolibre/types";
import { listingTypeName } from "@/lib/products/listing-groups/listing-option-label";
import { stockChannelLabel } from "@/lib/stock/stock-channel";
import type { StatusTone } from "@/lib/ui/tone";

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  active: { label: "Ativo", tone: "ok" },
  paused: { label: "Pausado", tone: "warning" },
  under_review: { label: "Em revisão", tone: "warning" },
  closed: { label: "Encerrado", tone: "neutral" },
  inactive: { label: "Inativo", tone: "neutral" },
};

/** Foto, nome e preço do anúncio: aparece primeiro, só com o que o anúncio já traz. */
export function ItemHeader({
  item,
  price,
  options,
}: {
  item: ItemBody;
  /** Preço de hoje e promoção (chegam depois). */
  price: ReactNode;
  /** Outras opções de venda do produto (chegam depois). */
  options: ReactNode;
}) {
  const imageUrl = bestItemImageUrl(item);
  const sku = getItemSku(item);
  const status = STATUS[item.status] ?? { label: item.status, tone: "neutral" as const };
  const shipping = stockChannelLabel(item.shipping?.logistic_type);

  return (
    <section className="grid overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)] md:grid-cols-[20rem_minmax(0,1fr)] lg:grid-cols-[26rem_minmax(0,1fr)]">
      <div className="relative flex h-72 items-center justify-center border-b border-[var(--border)] md:h-auto md:min-h-96 md:border-b-0 md:border-r">
        {imageUrl ? (
          <Image
            src={mlImageUrlForSize(imageUrl, "large")}
            alt={`Foto de ${item.title}`}
            fill
            // Direto do servidor do ML, sem gastar a cota de imagem da Vercel.
            unoptimized
            priority
            className="object-contain p-6 sm:p-8"
          />
        ) : (
          <ImageOff className="size-8 text-[var(--muted-foreground)]" aria-hidden />
        )}
      </div>

      <div className="flex min-w-0 flex-col p-6 sm:p-8 lg:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          <Badge variant="secondary">{listingTypeName(item.listing_type_id)}</Badge>
          <Badge variant="secondary">{item.catalog_listing ? "Catálogo" : "Próprio"}</Badge>
          {shipping ? <Badge variant="secondary">{shipping}</Badge> : null}
          {item.shipping?.free_shipping ? <Badge variant="secondary">Frete grátis</Badge> : null}
        </div>

        <h1 className="mt-4 text-2xl font-bold leading-tight tracking-tight text-balance text-[var(--foreground)] sm:text-3xl">
          {item.title}
        </h1>
        <p className="mt-2 break-words text-sm text-[var(--muted-foreground)]">
          {sku ?? "Sem SKU"} · {item.id}
        </p>

        <div className="mt-6">{price}</div>

        <div className="mt-auto flex flex-wrap gap-3 pt-8">
          <Button asChild>
            <Link href={`/dashboard/calculadora?anuncio=${item.id}`} prefetch={false}>
              <Calculator aria-hidden />
              Simular preço
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <a href={item.permalink} target="_blank" rel="noopener noreferrer">
              Ver no Mercado Livre
              <ExternalLink aria-hidden />
            </a>
          </Button>
        </div>

        {options}
      </div>
    </section>
  );
}
