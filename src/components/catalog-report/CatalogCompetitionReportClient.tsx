"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Clock, RefreshCw } from "lucide-react";
import {
  ItemListSearch,
  itemListSearchEmptyMessage,
} from "@/components/shared/listings/ItemListSearch";
import {
  ListingStatusBadge,
  listingRowMutedClass,
} from "@/components/shared/listings/ListingStatusBadge";
import {
  ShowPausedListingsSwitch,
  countPausedListings,
  filterListingsByPausedVisibility,
} from "@/components/shared/listings/ShowPausedListingsSwitch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserFeedback } from "@/components/ui/user-feedback";
import { filterByItemListSearch } from "@/lib/item-list-search";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { SortableTh } from "@/components/ui/sortable-th";
import { useTableSort } from "@/hooks/use-table-sort";
import { CatalogCompetitionReportSkeleton } from "@/components/catalog-report/CatalogCompetitionReportSkeleton";
import type { CatalogReportRow } from "@/lib/catalog-report/catalog-report-groups";
import { listingOptionLabel } from "@/lib/products/listing-groups/listing-option-label";
import {
  catalogStatusHint,
  catalogStatusLabel,
} from "@/lib/catalog-report/catalog-status-label";

type ReportItem = CatalogReportRow;

type ReportResponse = {
  pollStats: {
    todayCount: number;
    lastRunAt: string | null;
    lastRunSource: string | null;
    timezone: string;
  };
  items: ReportItem[];
};

function statusBadgeClass(status: string | null) {
  if (status === "winning") {
    return "inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-600 ring-1 ring-inset ring-emerald-500/20 dark:text-emerald-400";
  }
  if (status === "losing") {
    return "inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2 py-1 text-xs font-semibold text-rose-600 ring-1 ring-inset ring-rose-500/20 dark:text-rose-400";
  }
  if (status === "shared") {
    return "inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2 py-1 text-xs font-semibold text-amber-600 ring-1 ring-inset ring-amber-500/20 dark:text-amber-400";
  }
  return "inline-flex items-center gap-1.5 rounded-full bg-[var(--muted)] px-2 py-1 text-xs font-semibold text-[var(--muted-foreground)] ring-1 ring-inset ring-[var(--border)]";
}

function statusDotClass(status: string | null): string {
  if (status === "winning") return "size-1.5 rounded-full bg-emerald-500";
  if (status === "losing") return "size-1.5 rounded-full bg-rose-500";
  if (status === "shared") return "size-1.5 rounded-full bg-amber-500";
  return "size-1.5 rounded-full bg-[var(--muted-foreground)]";
}

const statusLabel = catalogStatusLabel;

/**
 * Opções de venda do produto dentro da linha (Clássico, Premium…): cada uma
 * concorre separada no catálogo, com o próprio status. Quando uma opção
 * ganha, a outra aparece "perdendo" para ela — não para um concorrente.
 */
function CatalogProductOptions({
  options,
  expanded,
  onToggle,
}: {
  options: NonNullable<ReportItem["options"]>;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="mt-1">
      <button
        type="button"
        className="text-[11px] font-medium text-[var(--primary)] underline-offset-2 hover:underline"
        aria-expanded={expanded}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onToggle();
        }}
      >
        {expanded ? "Ocultar opções" : `${options.length} opções de venda`}
      </button>
      {expanded ? (
        <ul className="mt-1 space-y-1">
          {options.map((option) => (
            <li key={option.mlItemId} className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <Link
                href={`/dashboard/catalog-report/${option.mlItemId}`}
                className="font-mono text-[var(--muted-foreground)] hover:underline"
                onClick={(event) => event.stopPropagation()}
              >
                {listingOptionLabel(option, options)} · {option.mlItemId}
              </Link>
              <span
                className={cn(statusBadgeClass(option.catalogStatus), "px-1.5 py-0.5 text-[10px]")}
                title={catalogStatusHint(option.catalogStatus) ?? undefined}
              >
                {statusLabel(option.catalogStatus)}
              </span>
              {option.siblingWinning && option.catalogStatus !== "winning" ? (
                <span className="text-[var(--muted-foreground)]">a outra opção está ganhando</span>
              ) : null}
              {option.mlStatus && option.mlStatus !== "active" ? (
                <span className="text-[var(--muted-foreground)]">({option.mlStatus})</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function formatLastRun(iso: string | null, timeZone: string): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

function itemMlStatus(row: ReportItem): string {
  return row.mlStatus ?? "active";
}

/** Ordem lógica de relevância: ganhando > compartilhando > perdendo > fora da disputa. */
const STATUS_RANK: Record<string, number> = {
  winning: 0,
  shared: 1,
  losing: 2,
};

function statusRank(status: string | null): number {
  return status !== null && status in STATUS_RANK ? STATUS_RANK[status] : 3;
}

type ReportSortKey = "item" | "status";

function reportSortValue(row: ReportItem, key: ReportSortKey): string | number {
  if (key === "status") return statusRank(row.catalogStatus);
  return row.skuSnapshot ?? row.titleSnapshot ?? row.mlItemId;
}

export function CatalogCompetitionReportClient() {
  const isMobile = useIsMobile();
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ReportResponse | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showPaused, setShowPaused] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const toggleExpanded = (mlItemId: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(mlItemId)) next.delete(mlItemId);
      else next.add(mlItemId);
      return next;
    });

  const statusVisibleItems = useMemo(
    () =>
      data
        ? filterListingsByPausedVisibility(data.items, showPaused, itemMlStatus)
        : [],
    [data, showPaused],
  );
  const pausedCount = useMemo(
    () => (data ? countPausedListings(data.items, itemMlStatus) : 0),
    [data],
  );
  const filteredItems = useMemo(
    () =>
      filterByItemListSearch(statusVisibleItems, searchQuery, (row) => ({
        sku: row.skuSnapshot,
        title: row.titleSnapshot,
        mlItemId: row.mlItemId,
        // Qualquer MLB das opções de venda acha o produto.
        extra: (row.options ?? []).map((option) => option.mlItemId),
      })),
    [statusVisibleItems, searchQuery],
  );
  const { sort, sortedRows: sortedItems, onSortChange } = useTableSort<
    ReportItem,
    ReportSortKey
  >(filteredItems, reportSortValue, { key: "item", direction: "asc" });

  async function loadReport() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/reports/catalog-competition");
      const json = (await res.json()) as ReportResponse | { error?: string };
      if (!res.ok) {
        setError(
          (json as { error?: string }).error ?? "Falha ao carregar relatório.",
        );
        return;
      }
      setData(json as ReportResponse);
    } catch {
      setError("Falha de rede ao carregar relatório.");
    } finally {
      setLoading(false);
    }
  }

  async function collectSnapshot() {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/ml/catalog-competition/snapshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        changed?: number;
      };
      if (!res.ok) {
        setError(json.error ?? "Falha ao coletar snapshot.");
        return;
      }
      await loadReport();
    } catch {
      setError("Falha de rede ao coletar snapshot.");
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadReport();
  }, []);

  return (
    <div className="space-y-6">
      {data ? (
        <Card className="border-dashed bg-[var(--muted)]/20">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 sm:pt-6">
            <div className="flex items-center gap-2 text-sm">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--background)] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                <Clock className="size-4" />
              </span>
              <div>
                <span className="font-medium">Coletas hoje:</span>{" "}
                <span className="text-lg font-semibold tabular-nums text-[var(--foreground)]">
                  {data.pollStats.todayCount}
                </span>
                <div className="text-[var(--muted-foreground)]">
                  Última coleta às{" "}
                  {formatLastRun(
                    data.pollStats.lastRunAt,
                    data.pollStats.timezone,
                  )}
                  {data.pollStats.lastRunSource
                    ? ` (${data.pollStats.lastRunSource === "cron" ? "cron" : "manual"})`
                    : ""}
                </div>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void collectSnapshot()}
              disabled={refreshing}
            >
              <RefreshCw className="mr-1.5 size-4" />
              {refreshing ? "Atualizando..." : "Coletar snapshot agora"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void collectSnapshot()}
            disabled={refreshing}
          >
            <RefreshCw className="mr-1.5 size-4" />
            {refreshing ? "Atualizando..." : "Coletar snapshot agora"}
          </Button>
        </div>
      )}

      {error ? <UserFeedback>{error}</UserFeedback> : null}

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Anúncios de catálogo</CardTitle>
            <ShowPausedListingsSwitch
              checked={showPaused}
              onCheckedChange={setShowPaused}
              pausedCount={pausedCount}
              disabled={loading || !data?.items.length}
            />
          </div>
          {data && data.items.length > 0 ? (
            <ItemListSearch
              value={searchQuery}
              onChange={setSearchQuery}
              filteredCount={filteredItems.length}
              totalCount={statusVisibleItems.length}
            />
          ) : null}
        </CardHeader>
        <CardContent>
          {loading ? (
            <CatalogCompetitionReportSkeleton />
          ) : !data || data.items.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              Sem dados de catálogo ainda. Clique em &quot;Coletar snapshot
              agora&quot; ou aguarde a próxima coleta automática.
            </p>
          ) : filteredItems.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              {itemListSearchEmptyMessage(searchQuery)}
            </p>
          ) : isMobile ? (
            <div className="space-y-2">
              {sortedItems.map((row) => {
                const mlStatus = itemMlStatus(row);
                return (
                  <Link
                    key={row.mlItemId}
                    href={`/dashboard/catalog-report/${row.mlItemId}`}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border border-[var(--border)] px-3 py-2.5 transition-colors active:bg-[var(--muted)]/40",
                      listingRowMutedClass(mlStatus, 0, 0),
                    )}
                  >
                    <span className="relative inline-flex size-11 shrink-0 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--muted)]">
                      {row.imageUrlSnapshot ? (
                        <Image
                          src={row.imageUrlSnapshot}
                          alt={row.titleSnapshot ?? ""}
                          fill
                          sizes="44px"
                          className="object-contain"
                        />
                      ) : null}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="truncate font-medium text-[var(--primary)]">
                          {row.skuSnapshot ?? "Sem SKU"}
                        </div>
                        <ListingStatusBadge
                          status={mlStatus}
                          mlStock={0}
                          warehouseStock={0}
                        />
                      </div>
                      <div className="truncate text-xs text-[var(--muted-foreground)]">
                        {row.titleSnapshot ?? "Sem título sincronizado"}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--muted-foreground)]">
                        {row.mlItemId}
                      </div>
                      <div className="mt-1">
                        <span
                          className={statusBadgeClass(row.catalogStatus)}
                          title={catalogStatusHint(row.catalogStatus) ?? undefined}
                        >
                          <span className={statusDotClass(row.catalogStatus)} />
                          {statusLabel(row.catalogStatus)}
                        </span>
                      </div>
                      {row.options ? (
                        <CatalogProductOptions
                          options={row.options}
                          expanded={expanded.has(row.mlItemId)}
                          onToggle={() => toggleExpanded(row.mlItemId)}
                        />
                      ) : null}
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="border-b border-[var(--border)] text-xs text-[var(--muted-foreground)]">
                  <tr>
                    <SortableTh
                      label="Item"
                      sortKey="item"
                      sort={sort}
                      onSortChange={onSortChange}
                      align="left"
                      className="py-2 pr-3"
                    />
                    <SortableTh
                      label="Status"
                      sortKey="status"
                      sort={sort}
                      onSortChange={onSortChange}
                      align="left"
                      className="py-2 pr-3"
                    />
                  </tr>
                </thead>
                <tbody>
                  {sortedItems.map((row) => {
                    const mlStatus = itemMlStatus(row);
                    return (
                      <tr
                        key={row.mlItemId}
                        className={cn(
                          "border-b border-[var(--border)] transition-colors hover:bg-[var(--muted)]/20",
                          listingRowMutedClass(mlStatus, 0, 0),
                        )}
                      >
                        <td className="py-2 pr-3">
                          <Link
                            href={`/dashboard/catalog-report/${row.mlItemId}`}
                            className="group flex items-center gap-2.5 rounded-md px-1 py-0.5 hover:bg-[var(--muted)]/40"
                          >
                            <span className="relative inline-flex size-10 shrink-0 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--muted)]">
                              {row.imageUrlSnapshot ? (
                                <Image
                                  src={row.imageUrlSnapshot}
                                  alt={row.titleSnapshot ?? ""}
                                  fill
                                  sizes="40px"
                                  className="object-contain"
                                />
                              ) : null}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="truncate font-medium text-[var(--primary)] group-hover:underline">
                                  {row.skuSnapshot ?? "Sem SKU"}
                                </div>
                                <ListingStatusBadge
                                  status={mlStatus}
                                  mlStock={0}
                                  warehouseStock={0}
                                />
                              </div>
                              <div className="max-w-[400px] truncate text-xs text-[var(--muted-foreground)]">
                                {row.titleSnapshot ?? "Sem título sincronizado"}
                              </div>
                              <div className="font-mono text-[11px] text-[var(--muted-foreground)]">
                                {row.mlItemId}
                              </div>
                            </div>
                          </Link>
                          {row.options ? (
                            <div className="pl-[3.25rem]">
                              <CatalogProductOptions
                                options={row.options}
                                expanded={expanded.has(row.mlItemId)}
                                onToggle={() => toggleExpanded(row.mlItemId)}
                              />
                            </div>
                          ) : null}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={statusBadgeClass(row.catalogStatus)}
                            title={catalogStatusHint(row.catalogStatus) ?? undefined}
                          >
                            {statusLabel(row.catalogStatus)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
