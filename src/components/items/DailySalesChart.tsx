"use client";

import { useState, type PointerEvent } from "react";
import { formatMoneyWhole } from "@/lib/format-money";
import { formatYmdShortBR } from "@/lib/format-date";
import type { ListingSalesDay } from "@/lib/items/listing-sales";
import { cn } from "@/lib/utils";

function unitsText(units: number): string {
  return units === 1 ? "1 unidade" : `${units.toLocaleString("pt-BR")} unidades`;
}

/**
 * Faturamento por dia, sobre o fundo azul. Uma linha de leitura acima das
 * barras mostra o dia apontado (mouse, toque ou setas) e, sem nada apontado,
 * o melhor dia.
 */
export function DailySalesChart({ days }: { days: ListingSalesDay[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const bestIndex = days.reduce(
    (best, day, index) => (day.revenue > (days[best]?.revenue ?? 0) ? index : best),
    0,
  );
  const best = days[bestIndex];
  const shown = days[activeIndex ?? bestIndex];
  if (!best || !shown) return null;

  function pointAt(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setActiveIndex(Math.min(days.length - 1, Math.max(0, Math.floor(ratio * days.length))));
  }

  function moveBy(step: number) {
    setActiveIndex((index) =>
      Math.min(days.length - 1, Math.max(0, (index ?? bestIndex) + step)),
    );
  }

  return (
    <div className="min-w-0">
      <p className="text-sm tabular-nums" aria-live="polite">
        <span className="text-[var(--primary-foreground)]/70">
          {activeIndex === null ? "Melhor dia: " : ""}
          {formatYmdShortBR(shown.ymd)}
        </span>{" "}
        <span className="font-semibold">{formatMoneyWhole(shown.revenue)}</span>
        <span className="text-[var(--primary-foreground)]/70"> · {unitsText(shown.units)}</span>
      </p>
      <div
        role="group"
        aria-label={`Faturamento por dia nos últimos ${days.length} dias. Use as setas para ver cada dia.`}
        tabIndex={0}
        className="mt-3 flex h-40 touch-pan-y items-end rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-foreground)]/60 sm:h-48"
        onPointerMove={pointAt}
        onPointerDown={pointAt}
        onPointerLeave={() => setActiveIndex(null)}
        onBlur={() => setActiveIndex(null)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          moveBy(event.key === "ArrowLeft" ? -1 : 1);
        }}
      >
        {days.map((day, index) => (
          <span key={day.ymd} className="flex h-full flex-1 items-end px-px" aria-hidden>
            <span
              className={cn(
                "w-full rounded-t-[4px] transition-colors",
                index === (activeIndex ?? bestIndex)
                  ? "bg-[var(--primary-foreground)]"
                  : "bg-[var(--primary-foreground)]/40",
              )}
              style={{ height: `max(2px, ${(day.revenue / best.revenue) * 100}%)` }}
            />
          </span>
        ))}
      </div>
      <p
        aria-hidden
        className="mt-2 flex justify-between text-xs tabular-nums text-[var(--primary-foreground)]/70"
      >
        <span>{formatYmdShortBR(days[0]!.ymd)}</span>
        <span>{formatYmdShortBR(days.at(-1)!.ymd)}</span>
      </p>
    </div>
  );
}
