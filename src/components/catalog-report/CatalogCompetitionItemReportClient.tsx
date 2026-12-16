"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { reportsConfig } from "@/config/reports";
import { catalogStatusLabel } from "@/lib/catalog-report/catalog-status-label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ItemPageLink } from "@/components/shared/listings/ItemPageLink";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { UserFeedback } from "@/components/ui/user-feedback";

type DetailResponse = {
  from: string;
  to: string;
  timezone: string;
  catalogPolledAt: string | null;
  pollIsStale: boolean;
  item: {
    mlItemId: string;
    titleSnapshot: string | null;
    skuSnapshot: string | null;
    imageUrlSnapshot: string | null;
    catalogStatus: string | null;
    catalogSellerPrice: number | null;
    catalogPriceToWin: number | null;
  };
  totals: { winning: number; losing: number; shared: number; unknown: number };
  days: Array<{
    dayKey: string;
    label: string;
    unitsSold: number;
    entries: Array<{
      from: string;
      to: string;
      status: string;
      statusLabel: string;
      minutes: number;
      sellerPrice: number | null;
      priceToWin: number | null;
      sellerPriceLabel: string | null;
      priceToWinLabel: string | null;
      unitsSold: number;
      source: "event" | "snapshot";
    }>;
  }>;
};

function fmtMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h <= 0) return `${m}m`;
  return `${h}h ${m}m`;
}

function statusClass(status: string | null): string {
  if (status === "winning") {
    return "inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-600 ring-1 ring-inset ring-emerald-500/20 dark:text-emerald-400";
  }
  if (status === "losing") {
    return "inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-0.5 font-semibold text-rose-600 ring-1 ring-inset ring-rose-500/20 dark:text-rose-400";
  }
  if (status === "shared") {
    return "inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-0.5 font-semibold text-amber-600 ring-1 ring-inset ring-amber-500/20 dark:text-amber-400";
  }
  return "inline-flex items-center gap-1.5 rounded-full bg-[var(--muted)] px-2.5 py-0.5 font-semibold text-[var(--muted-foreground)] ring-1 ring-inset ring-[var(--border)]";
}

function statusDotClass(status: string | null): string {
  if (status === "winning") return "size-1.5 rounded-full bg-emerald-500";
  if (status === "losing") return "size-1.5 rounded-full bg-rose-500";
  if (status === "shared") return "size-1.5 rounded-full bg-amber-500";
  return "size-1.5 rounded-full bg-[var(--muted-foreground)]";
}

function segmentClass(status: string): string {
  if (status === "winning") return "bg-emerald-500";
  if (status === "losing") return "bg-rose-500";
  if (status === "shared") return "bg-amber-400";
  return "bg-slate-400";
}

const statusLabel = catalogStatusLabel;

function isoDateInput(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: reportsConfig.catalogCompetitionTimezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function formatUnitsSold(units: number): string {
  if (units === 0) return "0 vendas";
  if (units === 1) return "1 venda";
  return `${units} vendas`;
}

function priceTooltip(entry: DetailResponse["days"][number]["entries"][number]): string {
  const parts: string[] = [];
  parts.push(formatUnitsSold(entry.unitsSold));
  if (entry.sellerPriceLabel) parts.push(`meu preço ${entry.sellerPriceLabel}`);
  if (entry.priceToWinLabel) parts.push(`para ganhar ${entry.priceToWinLabel}`);
  return ` — ${parts.join(" · ")}`;
}

function SalesChip({
  units,
  compact = false,
}: {
  units: number;
  compact?: boolean;
}) {
  const chipClass = compact
    ? "inline-flex items-center gap-1 rounded-md bg-[var(--background)] px-2 py-0.5 text-xs ring-1 ring-[var(--border)]"
    : "inline-flex items-center gap-1.5 rounded-md bg-[var(--background)] px-2.5 py-1 text-xs ring-1 ring-[var(--border)]";

  return (
    <span className={chipClass}>
      <span className="text-[var(--muted-foreground)]">Vendas</span>
      <span
        className={`font-semibold tabular-nums ${
          units > 0 ? "text-[var(--foreground)]" : "text-[var(--muted-foreground)]"
        }`}
      >
        {formatUnitsSold(units)}
      </span>
    </span>
  );
}

function PriceTags({
  sellerPriceLabel,
  priceToWinLabel,
  compact = false,
}: {
  sellerPriceLabel: string | null;
  priceToWinLabel: string | null;
  compact?: boolean;
}) {
  if (!sellerPriceLabel && !priceToWinLabel) return null;

  const chipClass = compact
    ? "inline-flex items-center gap-1 rounded-md bg-[var(--background)] px-2 py-0.5 text-xs ring-1 ring-[var(--border)]"
    : "inline-flex items-center gap-1.5 rounded-md bg-[var(--background)] px-2.5 py-1 text-xs ring-1 ring-[var(--border)]";

  return (
    <div className="flex flex-wrap gap-2">
      {sellerPriceLabel ? (
        <span className={chipClass}>
          <span className="text-[var(--muted-foreground)]">Meu preço</span>
          <span className="font-semibold tabular-nums text-[var(--foreground)]">
            {sellerPriceLabel}
          </span>
        </span>
      ) : null}
      {priceToWinLabel ? (
        <span className={chipClass}>
          <span className="text-[var(--muted-foreground)]">Para ganhar</span>
          <span className="font-semibold tabular-nums text-[var(--primary)]">
            {priceToWinLabel}
          </span>
        </span>
      ) : null}
    </div>
  );
}

function TimelineEntryRow({
  entry,
}: {
  entry: DetailResponse["days"][number]["entries"][number];
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)]/15 px-3 py-2.5 transition-colors hover:bg-[var(--muted)]/30 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className={statusClass(entry.status)}>
          <span className={statusDotClass(entry.status)} />
          {entry.statusLabel}
        </span>
        <span className="text-sm text-[var(--muted-foreground)]">
          das{" "}
          <span className="font-medium tabular-nums text-[var(--foreground)]">
            {entry.from}
          </span>{" "}
          às{" "}
          <span className="font-medium tabular-nums text-[var(--foreground)]">
            {entry.to}
          </span>
          {entry.minutes > 0 ? (
            <span className="ml-1.5 text-xs">({fmtMinutes(entry.minutes)})</span>
          ) : null}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        <SalesChip units={entry.unitsSold} />
        <PriceTags
          sellerPriceLabel={entry.sellerPriceLabel}
          priceToWinLabel={entry.priceToWinLabel}
        />
      </div>
    </div>
  );
}

function formatMoney(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function CatalogCompetitionItemReportClient({ itemId }: { itemId: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DetailResponse | null>(null);
  const [rangePreset, setRangePreset] = useState<"custom" | 7 | 15 | 30>(7);
  const [fromDate, setFromDate] = useState(() =>
    isoDateInput(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000)),
  );
  const [toDate, setToDate] = useState(() => isoDateInput(new Date()));

  async function loadDetail(range?: { fromDate: string; toDate: string }) {
    setLoading(true);
    setError(null);
    try {
      const effectiveFromDate = range?.fromDate ?? fromDate;
      const effectiveToDate = range?.toDate ?? toDate;
      const q = new URLSearchParams({
        fromDate: effectiveFromDate,
        toDate: effectiveToDate,
        tz: reportsConfig.catalogCompetitionTimezone,
      });
      const res = await fetch(
        `/api/reports/catalog-competition/items/${encodeURIComponent(itemId)}?${q.toString()}`,
      );
      const json = (await res.json()) as DetailResponse | { error?: string };
      if (!res.ok) {
        setError((json as { error?: string }).error ?? "Falha ao carregar detalhe.");
        return;
      }
      setData(json as DetailResponse);
    } catch {
      setError("Falha de rede ao carregar detalhe.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  function applyPreset(days: 7 | 15 | 30) {
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - (days - 1));
    const nextFromDate = isoDateInput(from);
    const nextToDate = isoDateInput(to);
    setRangePreset(days);
    setFromDate(nextFromDate);
    setToDate(nextToDate);
    void loadDetail({ fromDate: nextFromDate, toDate: nextToDate });
  }

  const totalMinutes = useMemo(() => {
    if (!data) return 0;
    return (
      data.totals.winning + data.totals.losing + data.totals.shared + data.totals.unknown
    );
  }, [data]);

  return (
    <div className="space-y-6">
      <Card className="border-dashed">
        <CardContent className="flex flex-wrap items-end gap-3 pt-6 sm:pt-6">
          <div>
            <label className="mb-1 block text-xs text-[var(--muted-foreground)]">
              Período
            </label>
            <DateRangePicker
              fromYmd={fromDate}
              toYmd={toDate}
              disabled={loading}
              onChange={(from, to) => {
                setRangePreset("custom");
                setFromDate(from);
                setToDate(to);
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={rangePreset === 7 ? "default" : "outline"}
              size="sm"
              onClick={() => applyPreset(7)}
              disabled={loading}
            >
              Últimos 7 dias
            </Button>
            <Button
              variant={rangePreset === 15 ? "default" : "outline"}
              size="sm"
              onClick={() => applyPreset(15)}
              disabled={loading}
            >
              Últimos 15 dias
            </Button>
            <Button
              variant={rangePreset === 30 ? "default" : "outline"}
              size="sm"
              onClick={() => applyPreset(30)}
              disabled={loading}
            >
              Últimos 30 dias
            </Button>
          </div>
          <Button size="sm" onClick={() => void loadDetail()} disabled={loading}>
            {loading ? "Carregando..." : "Atualizar período"}
          </Button>
        </CardContent>
      </Card>

      {error ? <UserFeedback>{error}</UserFeedback> : null}

      {data ? (
        <Card className="overflow-hidden">
          <CardContent className="pt-6 sm:pt-6">
            <div className="flex items-center gap-4">
              <span className="relative inline-flex size-16 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 ring-1 ring-[var(--border)]">
                {data.item.imageUrlSnapshot ? (
                  <Image
                    src={data.item.imageUrlSnapshot}
                    alt={data.item.titleSnapshot ?? ""}
                    fill
                    sizes="64px"
                    className="object-contain p-1"
                  />
                ) : null}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="truncate text-base font-semibold text-[var(--foreground)]">
                    {data.item.skuSnapshot ?? "Sem SKU"}
                  </div>
                  <span className={statusClass(data.item.catalogStatus)}>
                    <span className={statusDotClass(data.item.catalogStatus)} />
                    {statusLabel(data.item.catalogStatus)}
                  </span>
                </div>
                <div className="truncate text-sm text-[var(--muted-foreground)]">
                  {data.item.titleSnapshot ?? "Sem título sincronizado"}
                </div>
                <div className="font-mono text-xs text-[var(--muted-foreground)]">
                  {data.item.mlItemId}
                </div>
              </div>
              <Button asChild variant="outline" size="sm" className="shrink-0">
                <ItemPageLink mlItemId={data.item.mlItemId} className="hover:no-underline">
                  Ver anúncio
                </ItemPageLink>
              </Button>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted-foreground)]">
              <span>
                Fuso: {data.timezone} · Total observado:{" "}
                <span className="font-medium text-[var(--foreground)]">
                  {fmtMinutes(totalMinutes)}
                </span>
                {data.pollIsStale ? (
                  <span className="ml-1 text-amber-600 dark:text-amber-400">
                    · coleta atrasada (&gt;30 min)
                  </span>
                ) : null}
              </span>
              {data.item.catalogSellerPrice !== null ||
              data.item.catalogPriceToWin !== null ? (
                <PriceTags
                  compact
                  sellerPriceLabel={
                    data.item.catalogSellerPrice !== null
                      ? formatMoney(data.item.catalogSellerPrice)
                      : null
                  }
                  priceToWinLabel={
                    data.item.catalogPriceToWin !== null
                      ? formatMoney(data.item.catalogPriceToWin)
                      : null
                  }
                />
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-4">
        {data && data.days.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-sm text-[var(--muted-foreground)] sm:pt-6">
              Nenhum período com status observado no intervalo selecionado.
              {data.item.catalogStatus ? (
                <>
                  {" "}
                  Status atual:{" "}
                  <span className={statusClass(data.item.catalogStatus)}>
                    <span className={statusDotClass(data.item.catalogStatus)} />
                    {statusLabel(data.item.catalogStatus)}
                  </span>
                  .
                </>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
        {data?.days.map((day) => (
          <Card
            key={day.dayKey}
            className="transition-shadow hover:shadow-md"
          >
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-base capitalize">{day.label}</CardTitle>
              <span className="text-sm text-[var(--muted-foreground)]">
                Total do dia:{" "}
                <span
                  className={`font-semibold tabular-nums ${
                    day.unitsSold > 0
                      ? "text-[var(--foreground)]"
                      : "text-[var(--muted-foreground)]"
                  }`}
                >
                  {formatUnitsSold(day.unitsSold)}
                </span>
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {day.entries.length === 0 ? (
                <p className="text-sm text-[var(--muted-foreground)]">Sem eventos.</p>
              ) : (
                <>
                  <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--muted)]">
                    {day.entries.map((entry, idx) => {
                      const dayTotal = day.entries.reduce(
                        (sum, part) => sum + part.minutes,
                        0,
                      );
                      const widthPct =
                        dayTotal > 0 ? (entry.minutes / dayTotal) * 100 : 0;
                      return (
                        <div
                          key={`${day.dayKey}-bar-${idx}`}
                          className={`${segmentClass(entry.status)} transition-opacity hover:opacity-80`}
                          style={{ width: `${widthPct}%` }}
                          title={`${entry.statusLabel}: ${entry.from} - ${entry.to} (${fmtMinutes(
                            entry.minutes,
                          )})${priceTooltip(entry)}`}
                        />
                      );
                    })}
                  </div>
                  <div className="space-y-2">
                    {day.entries.map((entry, idx) => (
                      <TimelineEntryRow key={`${day.dayKey}-${idx}`} entry={entry} />
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
