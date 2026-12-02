import { StatusPill } from "@/components/shared/metrics/StatusPill";
import { formatMoneyBRL } from "@/lib/format-money";
import { formatPercent } from "@/lib/format-percent";

/** Preço de venda de hoje, com o desconto quando há promoção. */
export function ItemPrice({
  salePrice,
  regularPrice,
  pmaPrice,
}: {
  salePrice: number;
  regularPrice: number | null;
  pmaPrice: number | null;
}) {
  return (
    <div>
      {regularPrice !== null ? (
        <p className="text-sm text-[var(--muted-foreground)]">
          <span className="sr-only">De </span>
          <s>{formatMoneyBRL(regularPrice)}</s>
        </p>
      ) : null}
      <p className="flex flex-wrap items-center gap-3">
        <span className="text-4xl font-bold tabular-nums tracking-tight text-[var(--foreground)] sm:text-5xl">
          {formatMoneyBRL(salePrice)}
        </span>
        {regularPrice !== null ? (
          <StatusPill tone="ok">
            {formatPercent((1 - salePrice / regularPrice) * 100, 0)} de desconto
          </StatusPill>
        ) : null}
        {pmaPrice !== null && salePrice < pmaPrice ? (
          <StatusPill tone="warning">Abaixo do PMA de {formatMoneyBRL(pmaPrice)}</StatusPill>
        ) : null}
      </p>
    </div>
  );
}
