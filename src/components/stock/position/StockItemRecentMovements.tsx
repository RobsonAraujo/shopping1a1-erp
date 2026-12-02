import Link from "next/link";
import type { StockMovementRow } from "@/lib/stock/stock-page-data";
import { formatDateTime, formatSignedUnits } from "@/components/stock/stock-format";

/** Últimas movimentações na gaveta do produto. `movements = null`: ainda carregando. */
export function StockItemRecentMovements({
  stockItemId,
  movements,
}: {
  stockItemId: string;
  movements: StockMovementRow[] | null;
}) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">Últimas movimentações</h3>
      {movements == null ? null : movements.length > 0 ? (
        <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] text-sm">
          {movements.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0">
                <span className="font-medium">{m.typeLabel}</span>
                {m.channelLabel ? <span className="text-[var(--muted-foreground)]"> · {m.channelLabel}</span> : null}
                {m.location === "full" ? <span className="text-[var(--muted-foreground)]"> · no Full</span> : null}
                <span className="block text-xs text-[var(--muted-foreground)]">
                  {formatDateTime(m.occurredAt)}
                  {m.reason ? ` · ${m.reason}` : ""}
                </span>
              </span>
              <span
                className={
                  m.location === "full"
                    ? "shrink-0 tabular-nums text-[var(--muted-foreground)]"
                    : m.quantity > 0
                      ? "shrink-0 font-medium tabular-nums text-emerald-700 dark:text-emerald-400"
                      : "shrink-0 font-medium tabular-nums"
                }
              >
                {formatSignedUnits(m.quantity)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--muted-foreground)]">Nenhuma movimentação ainda.</p>
      )}
      <Link
        href={`/dashboard/inventory/movimentacoes?item=${stockItemId}`}
        className="mt-2 inline-block text-xs font-medium text-[var(--primary)] underline-offset-2 hover:underline"
      >
        Ver extrato completo
      </Link>
    </section>
  );
}
