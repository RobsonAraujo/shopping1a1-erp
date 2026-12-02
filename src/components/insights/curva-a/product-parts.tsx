import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { RotinaThumb } from "@/components/rotina/RotinaThumb";
import { curvaAConfig } from "@/config/curva-a";
import { formatMoneyWhole } from "@/lib/format-money";
import { formatPercent } from "@/lib/format-percent";
import type { CurvaAProductView } from "@/lib/insights/curva-a/curva-a-data";
import { revenueChangePercent } from "@/lib/insights/curva-a/curva-a-rank";
import type { CurvaANotice } from "@/lib/insights/curva-a/curva-a-stock";
import { mlImageUrlForSize } from "@/lib/mercadolibre/item-image";
import { STATUS_PILL_CLASS, valueToneClass, type StatusTone } from "@/lib/ui/tone";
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

/** "↑ 32%" contra os 30 dias anteriores. */
export function RevenueChange({
  revenue,
  previousRevenue,
}: {
  revenue: number;
  previousRevenue: number;
}) {
  const change = revenueChangePercent(revenue, previousRevenue);
  if (change === null) return null;
  const Icon = change >= 0 ? ArrowUp : ArrowDown;
  const direction = change >= 0 ? "Subiu" : "Caiu";
  return (
    <span
      title={`Contra os ${curvaAConfig.periodDays} dias anteriores (${formatMoneyWhole(previousRevenue)})`}
      className={cn(
        "inline-flex items-center gap-0.5 text-sm font-medium tabular-nums",
        valueToneClass(change),
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{direction} </span>
      {formatPercent(Math.abs(change), 0)}
    </span>
  );
}

const NOTICE_TONE: Record<CurvaANotice["kind"], StatusTone> = {
  out_of_stock: "danger",
  low_stock: "warning",
  entered_curve: "ok",
};

function noticeText(notice: CurvaANotice): string {
  switch (notice.kind) {
    case "out_of_stock":
      return `Sem estoque: cerca de ${formatMoneyWhole(notice.lostPerDay)} por dia parados`;
    case "low_stock":
      return notice.daysOfStock === 0
        ? `Acaba hoje e repor leva ${formatDays(notice.leadTimeDays)}`
        : `Dura ${formatDays(notice.daysOfStock)} e repor leva ${formatDays(notice.leadTimeDays)}`;
    case "entered_curve":
      return "Entrou na curva A agora";
  }
}

export function ProductNotice({ notice }: { notice: CurvaANotice | null }) {
  if (!notice) return null;
  const tone = STATUS_PILL_CLASS[NOTICE_TONE[notice.kind]];
  return (
    <p
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        tone.wrap,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", tone.dot)} aria-hidden />
      {noticeText(notice)}
    </p>
  );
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
