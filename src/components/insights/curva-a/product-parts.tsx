import Link from "next/link";
import { RotinaThumb } from "@/components/rotina/RotinaThumb";
import { PlanningInfoTrigger } from "@/components/shared/metrics/PlanningInfoTrigger";
import { StatusPill } from "@/components/shared/metrics/StatusPill";
import { curvaAConfig } from "@/config/curva-a";
import { formatMoneyWhole } from "@/lib/format-money";
import type { CurvaAProductView } from "@/lib/insights/curva-a/curva-a-data";
import type { CurvaANotice } from "@/lib/insights/curva-a/curva-a-stock";
import { mlImageUrlForSize } from "@/lib/mercadolibre/listings/item-image";
import { cn } from "@/lib/utils";

/** Peças usadas tanto nos três primeiros quanto na lista da Curva A. */

/**
 * Foto direto do servidor do ML, sem gastar a cota de imagem da Vercel: por
 * isso o tamanho certo é pedido na própria URL.
 */
export function ProductPhoto({
  imageUrl,
  variant,
}: {
  imageUrl: string | null;
  variant: "highlight" | "list";
}) {
  const highlight = variant === "highlight";
  return (
    <RotinaThumb
      src={imageUrl && mlImageUrlForSize(imageUrl, highlight ? "large" : "small")}
      size={highlight ? 400 : 56}
      unoptimized
      className={
        highlight
          ? "h-60 w-full rounded-none bg-[var(--card)] p-4"
          : "size-14 border border-[var(--border)] bg-[var(--card)] p-1"
      }
    />
  );
}

export function ProductTitleLink({
  product,
  className,
}: {
  product: { mlItemId: string; title: string };
  className?: string;
}) {
  return (
    <Link
      href={`/dashboard/items/${product.mlItemId}`}
      // Sem prefetch: seriam dezenas de chamadas ao servidor só de abrir a lista.
      prefetch={false}
      title={product.title}
      className={cn(
        "rounded-sm font-medium text-[var(--foreground)] hover:text-[var(--primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        className,
      )}
    >
      {product.title}
    </Link>
  );
}

function runOutText(daysOfStock: number): string {
  if (daysOfStock === 0) return "Pode acabar hoje";
  if (daysOfStock === 1) return "Pode acabar amanhã";
  return `Pode acabar em ${formatDays(daysOfStock)}`;
}

export function ProductNotice({ notice }: { notice: CurvaANotice | null }) {
  if (!notice) return null;
  switch (notice.kind) {
    case "out_of_stock":
      return (
        <StatusPill tone="danger">
          Sem estoque: cerca de {formatMoneyWhole(notice.lostPerDay)} por dia parados
        </StatusPill>
      );
    case "low_stock":
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-0.5">
            <StatusPill tone="warning">{runOutText(notice.daysOfStock)}</StatusPill>
            <PlanningInfoTrigger
              content={`Pelo ritmo de venda dos últimos ${curvaAConfig.periodDays} dias.`}
              label="Como calculamos quando acaba"
              className="size-6"
            />
          </span>
          <StatusPill tone="neutral">Repor leva {formatDays(notice.leadTimeDays)}</StatusPill>
        </div>
      );
    case "entered_curve":
      return <StatusPill tone="ok">Entrou na curva A agora</StatusPill>;
  }
}

export function formatDays(days: number): string {
  return days === 1 ? "1 dia" : `${days.toLocaleString("pt-BR")} dias`;
}

export function stockText(product: CurvaAProductView): string {
  if (product.stockUnits !== null && product.stockUnits <= 0) return "Zerado";
  return product.daysOfStock === null ? "—" : formatDays(product.daysOfStock);
}

export function reserveText(product: CurvaAProductView): string {
  if (product.moneyToReserve === null) return "—";
  return product.moneyToReserve === 0 ? "Nada agora" : formatMoneyWhole(product.moneyToReserve);
}

export function unitsText(units: number): string {
  return units === 1 ? "1 unidade" : `${units.toLocaleString("pt-BR")} unidades`;
}
