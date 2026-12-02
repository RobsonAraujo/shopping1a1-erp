import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SectionCard } from "@/components/items/SectionCard";
import { StatusPill } from "@/components/shared/metrics/StatusPill";
import { Button } from "@/components/ui/button";
import type { ItemStockData } from "@/lib/items/item-detail-data";

type PlanStep = { label: string; date: string; overdue: boolean };

/** As datas para agir, na ordem. Sem prazo de compra cadastrado, comprar e repor são o mesmo dia. */
function planSteps({ plan, purchaseLeadDays }: ItemStockData): PlanStep[] {
  const steps: PlanStep[] = [];
  if (purchaseLeadDays > 0 && plan.purchaseStartsOn) {
    steps.push({
      label: "Comprar até",
      date: plan.purchaseStartsOn,
      overdue: plan.purchaseIsOverdue,
    });
  }
  if (plan.searchStartsOn) {
    steps.push({
      label: "Começar a repor até",
      date: plan.searchStartsOn,
      overdue: plan.searchIsOverdue,
    });
  }
  if (plan.activeStockOn) {
    steps.push({ label: "Estoque novo à venda até", date: plan.activeStockOn, overdue: false });
  }
  return steps;
}

export function ItemStockCard({ stock, optionCount }: { stock: ItemStockData; optionCount: number }) {
  const steps = planSteps(stock);
  const { mlStock, warehouseStock, totalStock, openCycle } = stock;
  const noSales = stock.unitsInWindow <= 0;

  return (
    <SectionCard
      title="Quanto tempo o estoque dura"
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href="/dashboard/inventory" prefetch={false}>
            Abrir o Estoque
          </Link>
        </Button>
      }
    >
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-4xl font-bold tabular-nums tracking-tight text-[var(--foreground)]">
          {totalStock <= 0 ? "Zerado" : noSales ? "Sem previsão" : stock.plan.stockWillLast}
        </span>
        <span className="text-sm text-[var(--muted-foreground)]">
          {noSales
            ? `nenhuma venda nos últimos ${stock.windowDays} dias`
            : `no ritmo de venda dos últimos ${stock.windowDays} dias`}
        </span>
      </p>

      {totalStock > 0 ? (
        <div className="mt-6 flex h-4 gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {mlStock > 0 ? (
            <span className="bg-[var(--primary)]" style={{ flexGrow: mlStock, flexBasis: 0 }} />
          ) : null}
          {warehouseStock > 0 ? (
            <span
              className="bg-[var(--primary)]/35"
              style={{ flexGrow: warehouseStock, flexBasis: 0 }}
            />
          ) : null}
        </div>
      ) : null}
      <dl className="mt-4 grid grid-cols-3 gap-4">
        <Quantity label="No ML" value={mlStock} swatchClass="bg-[var(--primary)]" />
        <Quantity label="No galpão" value={warehouseStock} swatchClass="bg-[var(--primary)]/35" />
        <Quantity label="Total" value={totalStock} />
      </dl>
      {optionCount > 1 ? (
        <p className="mt-2 text-xs text-[var(--muted-foreground)]">
          É o estoque do produto, o mesmo para as {optionCount} opções de venda.
        </p>
      ) : null}

      {steps.length > 0 ? (
        <ol className="mt-8">
          {steps.map((step, index) => (
            <li key={step.label} className="relative flex gap-4 pb-5 last:pb-0">
              {index < steps.length - 1 ? (
                <span
                  aria-hidden
                  className="absolute left-[5px] top-4 h-full w-0.5 bg-[var(--border)]"
                />
              ) : null}
              <span
                aria-hidden
                className={`relative mt-1 size-3 shrink-0 rounded-full ${
                  step.overdue ? "bg-[var(--destructive)]" : "bg-[var(--primary)]"
                }`}
              />
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
                <span className="text-[var(--muted-foreground)]">{step.label}</span>
                <span className="flex items-center gap-2 font-medium tabular-nums text-[var(--foreground)]">
                  {step.overdue ? <StatusPill tone="danger">Atrasado</StatusPill> : null}
                  {step.date}
                </span>
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      {openCycle ? (
        <Link
          href={
            openCycle.kind === "full" ? "/dashboard/operacoes-full" : "/dashboard/compras?tab=kanban"
          }
          prefetch={false}
          className="mt-6 flex items-center justify-between gap-3 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm text-[var(--accent-foreground)] hover:underline"
        >
          <span>
            {openCycle.kind === "full" ? "Envio ao Full" : "Compra"} em andamento:{" "}
            <strong>{openCycle.columnLabel}</strong>
          </span>
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </Link>
      ) : null}
      {stock.warehouseNotes ? (
        <p className="mt-6 text-sm text-[var(--muted-foreground)]">
          <span className="font-medium text-[var(--foreground)]">Nota do galpão:</span>{" "}
          {stock.warehouseNotes}
        </p>
      ) : null}
    </SectionCard>
  );
}

function Quantity({
  label,
  value,
  swatchClass,
}: {
  label: string;
  value: number;
  swatchClass?: string;
}) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
        {swatchClass ? (
          <span className={`size-2 shrink-0 rounded-full ${swatchClass}`} aria-hidden />
        ) : null}
        {label}
      </dt>
      <dd className="text-xl font-semibold tabular-nums text-[var(--foreground)]">
        {value.toLocaleString("pt-BR")}
      </dd>
    </div>
  );
}
