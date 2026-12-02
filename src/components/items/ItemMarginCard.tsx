import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SectionCard } from "@/components/items/SectionCard";
import { Button } from "@/components/ui/button";
import { formatMoneyBRL } from "@/lib/format-money";
import { formatPercent } from "@/lib/format-percent";
import type { ItemMarginData } from "@/lib/items/item-detail-data";
import type { SaleSplit, SaleSplitPartKey } from "@/lib/items/sale-split";
import { STATUS_PILL_CLASS, valueToneClass } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

const TITLE = "Quanto sobra de cada venda";

/** Custos em tons do azul da marca, do mais forte ao mais claro; a sobra é a única em verde. */
const PART_CLASS: Record<SaleSplitPartKey, string> = {
  productCost: "bg-[var(--primary)]",
  mlFee: "bg-[var(--primary)]/75",
  shipping: "bg-[var(--primary)]/55",
  tax: "bg-[var(--primary)]/40",
  ads: "bg-[var(--primary)]/25",
  extraCosts: "bg-[var(--primary)]/15",
};

export function ItemMarginCard({ margin }: { margin: ItemMarginData | null }) {
  const actions = (
    <Button variant="outline" size="sm" asChild>
      <Link href="/dashboard/lucratividade" prefetch={false}>
        Abrir a Lucratividade
      </Link>
    </Button>
  );

  if (!margin?.split) {
    return (
      <SectionCard title={TITLE} actions={actions}>
        <MissingMargin margin={margin} />
      </SectionCard>
    );
  }
  return (
    <SectionCard title={TITLE} actions={actions}>
      <SplitView split={margin.split} />
    </SectionCard>
  );
}

function MissingMargin({ margin }: { margin: ItemMarginData | null }) {
  const blockers = margin?.issues.filter((issue) => issue.severity === "blocker") ?? [];
  if (blockers.length === 0) {
    return (
      <p className="text-sm text-[var(--foreground)]">
        Este anúncio não está à venda, então não há preço de hoje para calcular.
      </p>
    );
  }
  return (
    <>
      <p className="text-2xl font-bold tracking-tight text-[var(--foreground)]">
        Falta um dado para esta conta
      </p>
      <ul className="mt-5 space-y-5">
        {blockers.map((issue) => (
          <li key={issue.key} className="text-sm">
            <p className="font-semibold text-[var(--foreground)]">{issue.title}</p>
            <p className="mt-0.5 leading-relaxed text-[var(--muted-foreground)]">{issue.detail}</p>
            {issue.action ? (
              <Link
                href={issue.action.href}
                prefetch={false}
                className="mt-1.5 inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline"
              >
                {issue.action.label}
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

function SplitView({ split }: { split: SaleSplit }) {
  const isLoss = split.leftover < 0;
  const segments = split.parts.filter((part) => part.value > 0);

  return (
    <>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span
          className={cn(
            "text-4xl font-bold tabular-nums tracking-tight",
            valueToneClass(split.leftover),
          )}
        >
          {formatMoneyBRL(split.leftover)}
        </span>
        <span className="text-sm text-[var(--muted-foreground)]">
          {isLoss ? "de prejuízo, " : ""}
          {formatPercent(split.leftoverPercent)} do preço
          {split.includesAds ? "" : ", antes de ADS"}
        </span>
      </p>

      <div className="mt-6 flex h-4 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {segments.map((part) => (
          <span
            key={part.key}
            className={PART_CLASS[part.key]}
            style={{ flexGrow: part.value, flexBasis: 0 }}
          />
        ))}
        {split.leftover > 0 ? (
          <span
            className={STATUS_PILL_CLASS.ok.dot}
            style={{ flexGrow: split.leftover, flexBasis: 0 }}
          />
        ) : null}
      </div>

      <dl className="mt-6 space-y-3 text-sm">
        <div className="flex justify-between gap-4 font-medium text-[var(--foreground)]">
          <dt>Preço de hoje</dt>
          <dd className="pr-16 tabular-nums">{formatMoneyBRL(split.salePrice)}</dd>
        </div>
        {split.parts.map((part) => (
          <SplitRow
            key={part.key}
            label={part.value < 0 ? `${part.label} (crédito)` : part.label}
            swatchClass={part.value > 0 ? PART_CLASS[part.key] : undefined}
            // O custo sai do preço; o crédito entra.
            value={-part.value}
            percent={(-part.value / split.salePrice) * 100}
          />
        ))}
        <div className="border-t border-[var(--border)] pt-3 font-semibold text-[var(--foreground)]">
          <SplitRow
            label={isLoss ? "Você perde" : "Fica com você"}
            swatchClass={isLoss ? undefined : STATUS_PILL_CLASS.ok.dot}
            value={split.leftover}
            percent={split.leftoverPercent}
          />
        </div>
      </dl>
    </>
  );
}

function SplitRow({
  label,
  swatchClass,
  value,
  percent,
}: {
  label: string;
  swatchClass?: string;
  value: number;
  percent: number;
}) {
  return (
    <div className="flex items-center gap-3">
      <dt className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className={cn("size-2.5 shrink-0 rounded-full", swatchClass)} aria-hidden />
        {label}
      </dt>
      <dd className="flex items-baseline tabular-nums">
        {formatMoneyBRL(value)}
        <span className="w-16 text-right text-xs font-normal text-[var(--muted-foreground)]">
          {formatPercent(percent)}
        </span>
      </dd>
    </div>
  );
}
