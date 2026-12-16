import Link from "next/link";
import { CatalogPausedNotice } from "@/components/catalog-report/CatalogPausedNotice";
import { SectionCard } from "@/components/items/SectionCard";
import { StatusPill } from "@/components/shared/metrics/StatusPill";
import { Button } from "@/components/ui/button";
import { catalogStatusHint, catalogStatusLabel } from "@/lib/catalog-report/catalog-status-label";
import { formatDateTimeShortBR } from "@/lib/format-date";
import { formatMoneyBRL, formatMoneyBRLOrDash } from "@/lib/format-money";
import type { ItemCatalogData } from "@/lib/items/item-detail-data";
import type { StatusTone } from "@/lib/ui/tone";

const STATUS_TONE: Record<string, StatusTone> = {
  winning: "ok",
  losing: "danger",
  shared: "warning",
};

/** A disputa do catálogo: o que fazer com o preço, em uma frase. */
function headline(catalog: ItemCatalogData): string {
  const { status, sellerPrice, priceToWin } = catalog;
  if (status === "winning") return "Você está ganhando a vitrine";
  if (status === "shared") return "Você divide a vitrine com outros vendedores";
  if (status === "losing") {
    return sellerPrice !== null && priceToWin !== null && sellerPrice > priceToWin
      ? `Baixe ${formatMoneyBRL(sellerPrice - priceToWin)} para ganhar a vitrine`
      : "Outro vendedor está com a vitrine";
  }
  return catalogStatusHint(status) ?? catalogStatusLabel(status);
}

export function ItemCatalogCard({ itemId, catalog }: { itemId: string; catalog: ItemCatalogData }) {
  return (
    <SectionCard
      title="Disputa no catálogo"
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href={`/dashboard/catalog-report/${itemId}`} prefetch={false}>
            Ver a disputa completa
          </Link>
        </Button>
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div className="max-w-xl">
          <p className="text-2xl font-bold tracking-tight text-balance text-[var(--foreground)]">
            {headline(catalog)}
          </p>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <StatusPill tone={STATUS_TONE[catalog.status ?? ""] ?? "neutral"}>
              {catalogStatusLabel(catalog.status)}
            </StatusPill>
            {catalog.polledAt ? `Lido em ${formatDateTimeShortBR(catalog.polledAt)}` : null}
          </p>
        </div>
        <dl className="flex gap-10">
          <Price label="Seu preço" value={catalog.sellerPrice} />
          <Price label="Preço para ganhar" value={catalog.priceToWin} />
        </dl>
      </div>
    </SectionCard>
  );
}

function Price({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <dt className="text-xs text-[var(--muted-foreground)]">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums text-[var(--foreground)]">
        {formatMoneyBRLOrDash(value)}
      </dd>
    </div>
  );
}

/** O card com o status de catálogo pausado (`catalogCompetitionConfig.paused`). */
export function ItemCatalogPausedCard() {
  return (
    <SectionCard title="Disputa no catálogo">
      <CatalogPausedNotice>
        Enquanto isso, a disputa do anúncio fica fora do ar para não mostrar status velho.
      </CatalogPausedNotice>
    </SectionCard>
  );
}
