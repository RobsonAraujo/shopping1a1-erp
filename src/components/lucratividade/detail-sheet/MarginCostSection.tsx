"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  MaskedMoneyField,
  MaskedPercentField,
} from "@/components/shared/FinancialCostInputFields";
import { PlanningInfoTrigger } from "@/components/shared/metrics/PlanningInfoTrigger";
import type { FinancialEvaluationRow } from "@/lib/lucratividade/evaluation/financial-evaluation-data";

/**
 * Custos que entraram na margem. Na Simulação são os do cadastro atual. No
 * período, cada venda usa o custo da época dela (nivelamento do DRE, senão o
 * cadastro); quando algum nivelamento entrou, o campo mostra a média das
 * vendas em vez do cadastro.
 */
export function MarginCostSection({
  row,
  isSimulation,
}: {
  row: Pick<
    FinancialEvaluationRow,
    | "mlItemId"
    | "sku"
    | "isKitComposition"
    | "kitComponents"
    | "productCost"
    | "extraCosts"
    | "taxRatePercent"
    | "periodUnitsSold"
    | "periodLeveledUnits"
  >;
  isSimulation: boolean;
}) {
  const leveledUnits = isSimulation ? 0 : (row.periodLeveledUnits ?? 0);
  const leveled = leveledUnits > 0;
  const units = row.periodUnitsSold ?? 0;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {leveled ? "Custos das vendas" : "Custos do cadastro"}
        </p>
        <Link
          href="/dashboard/produtos"
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
        >
          Editar em Meus produtos
          <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>
      {row.isKitComposition && row.kitComponents ? (
        <p className="text-xs text-[var(--muted-foreground)]">
          Kit sem SKU próprio — custo e imposto vêm da composição:{" "}
          {row.kitComponents.map((c) => `${c.sku} × ${c.quantity}`).join(", ")}.
        </p>
      ) : row.sku ? (
        <p className="text-xs text-[var(--muted-foreground)]">SKU {row.sku}</p>
      ) : null}
      {leveled ? (
        <p className="text-xs text-[var(--muted-foreground)]">
          {leveledUnits >= units
            ? "Todas as vendas usaram o custo do nivelamento do DRE (época da venda)."
            : `${leveledUnits.toLocaleString("pt-BR")} de ${units.toLocaleString("pt-BR")} un. com o custo do nivelamento do DRE (época da venda); as demais, com o cadastro atual.`}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <MaskedMoneyField
          key={`product-cost-${row.mlItemId}`}
          id="product-cost"
          label={leveled ? "Custo médio das vendas" : "Custo de precificação"}
          value={row.productCost}
          readOnly
        />
        <MaskedMoneyField
          key={`extra-costs-${row.mlItemId}`}
          id="extra-costs"
          label={leveled ? "Custos extras (média)" : "Custos extras"}
          value={row.extraCosts}
          readOnly
        />
        <div className="relative">
          {row.isKitComposition ? (
            <PlanningInfoTrigger
              className="absolute -top-1 right-0"
              content="Anúncio kit: esta alíquota é a média ponderada dos impostos dos SKUs componentes cadastrados (ponderada pelo custo de cada um)."
            />
          ) : null}
          <MaskedPercentField
            key={`tax-rate-${row.mlItemId}`}
            id="tax-rate"
            label="Alíquota impostos"
            value={row.taxRatePercent}
            readOnly
          />
        </div>
      </div>
    </section>
  );
}
