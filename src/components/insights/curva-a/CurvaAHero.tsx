import Link from "next/link";
import { PlanningInfoTrigger } from "@/components/shared/metrics/PlanningInfoTrigger";
import { curvaAConfig } from "@/config/curva-a";
import { formatMoneyWhole } from "@/lib/format-money";
import type { CurvaAView } from "@/lib/insights/curva-a/curva-a-data";
import type { CurvaAReserve } from "@/lib/insights/curva-a/curva-a-stock";
import { formatYmdRangeShort } from "@/lib/lucratividade/period-presets";

const { periodDays, reserveDays } = curvaAConfig;

const RESERVE_HELP = `Para cada produto: unidades que vendem em ${reserveDays} dias, menos o que você já tem (galpão + Full), vezes o custo cadastrado. Exemplo: vende 60 em ${reserveDays} dias, tem 20 e custa R$ 50. Faltam 40, então guarde R$ 2.000.`;

/** A mensagem da página: quantos produtos sustentam a loja e quanto guardar para eles. */
export function CurvaAHero({ view }: { view: CurvaAView }) {
  const otherCount = view.sellingCount - view.curveCount;
  const rounded = Math.round((view.curveRevenue / view.totalRevenue) * 100);
  // "100%" só quando não sobra mesmo nenhum outro produto.
  const sharePercent = otherCount > 0 ? Math.min(99, rounded) : rounded;

  return (
    <section
      aria-labelledby="curva-a-headline"
      className="grid gap-8 rounded-3xl bg-[var(--primary)] p-6 text-[var(--primary-foreground)] sm:p-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-12"
    >
      <div className="min-w-0">
        <p className="text-sm text-[var(--primary-foreground)]/70">
          Últimos {periodDays} dias · {formatYmdRangeShort(view.periodStart, view.periodEnd)}
        </p>
        <h2
          id="curva-a-headline"
          className="mt-3 max-w-2xl text-3xl font-bold leading-tight tracking-tight text-balance sm:text-5xl sm:leading-[1.08]"
        >
          {view.curveCount === 1 ? "1 produto faz" : `${view.curveCount} produtos fazem`}{" "}
          {sharePercent}% do seu faturamento
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--primary-foreground)]/80 sm:text-base">
          {view.curveCount === 1 ? "Ele é a sua curva A." : "Eles são a sua curva A."} É aqui que
          vale colocar foco, estoque e dinheiro primeiro.
        </p>

        <div className="mt-8">
          <div className="flex h-3 gap-0.5" aria-hidden>
            <span
              className="rounded-l-full bg-[var(--primary-foreground)]"
              style={{ width: `${sharePercent}%` }}
            />
            <span className="flex-1 rounded-r-full bg-[var(--primary-foreground)]/25" />
          </div>
          <dl className="mt-3 flex justify-between gap-4 text-sm">
            <div>
              <dt className="text-[var(--primary-foreground)]/70">Curva A</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {formatMoneyWhole(view.curveRevenue)}
              </dd>
            </div>
            {otherCount > 0 ? (
              <div className="text-right">
                <dt className="text-[var(--primary-foreground)]/70">
                  {otherCount === 1 ? "O outro produto" : `Os outros ${otherCount} produtos`}
                </dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {formatMoneyWhole(view.totalRevenue - view.curveRevenue)}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </div>

      <ReserveBox reserve={view.reserve} />
    </section>
  );
}

function ReserveBox({ reserve }: { reserve: CurvaAReserve }) {
  return (
    <div className="flex flex-col justify-center rounded-2xl bg-[var(--primary-foreground)]/10 p-6">
      <p className="flex items-center gap-1 text-sm text-[var(--primary-foreground)]/80">
        Dinheiro para guardar
        <PlanningInfoTrigger
          content={RESERVE_HELP}
          label="Como calculamos o dinheiro para guardar"
          className="-my-1 text-[var(--primary-foreground)]/70"
        />
      </p>
      {reserve.total === null ? (
        <p className="mt-2 text-sm leading-relaxed">
          Falta o estoque ou o custo dos produtos para fazer esta conta.
        </p>
      ) : (
        <>
          <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight">
            {formatMoneyWhole(reserve.total)}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-balance text-[var(--primary-foreground)]/80">
            {reserve.total === 0
              ? `O estoque de hoje já cobre ${reserveDays} dias de venda.`
              : `para ter ${reserveDays} dias de estoque da curva A`}
          </p>
        </>
      )}
      <MissingNote reserve={reserve} />
    </div>
  );
}

function MissingNote({ reserve }: { reserve: CurvaAReserve }) {
  const linkClass = "font-medium underline underline-offset-2";
  if (reserve.missingStock === 0 && reserve.missingCost === 0) return null;
  return (
    <ul className="mt-4 space-y-1 border-t border-[var(--primary-foreground)]/15 pt-3 text-xs text-[var(--primary-foreground)]/80">
      {reserve.missingStock > 0 ? (
        <li>
          {reserve.missingStock} fora da conta, sem leitura de estoque.{" "}
          <Link href="/dashboard/inventory" prefetch={false} className={linkClass}>
            Abrir o Estoque
          </Link>
        </li>
      ) : null}
      {reserve.missingCost > 0 ? (
        <li>
          {reserve.missingCost} fora da conta, sem custo cadastrado.{" "}
          <Link href="/dashboard/produtos" prefetch={false} className={linkClass}>
            Abrir Produtos
          </Link>
        </li>
      ) : null}
    </ul>
  );
}
