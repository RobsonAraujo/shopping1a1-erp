"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { PlanningInfoTrigger } from "@/components/shared/metrics/PlanningInfoTrigger";
import { UserFeedback } from "@/components/ui/user-feedback";
import { formatFinancialPercent } from "@/lib/pricing/financial-margin";
import {
  formatYmdDayMonth,
  isTaxWindowStale,
  taxColumnExplainer,
} from "@/components/products/list/product-explainers";

const LINK_CLASS =
  "font-medium text-[var(--primary)] underline underline-offset-2";

type TaxNoteData = {
  taxRegime: "LUCRO_REAL" | "LUCRO_PRESUMIDO" | "SIMPLES";
  simplesAliquotaEfetivaPercent: number | null;
  taxReportGeneratedAt: string | null;
  taxWindow: { from: string; to: string } | null;
};

/**
 * De onde vem a coluna Imposto, em uma linha. O texto longo fica no ícone de
 * ajuda: a nota não pode empurrar a lista para baixo.
 */
export function ProductsTaxNote({ data }: { data: TaxNoteData | null }) {
  if (!data) return null;

  if (data.taxRegime === "SIMPLES") {
    if (data.simplesAliquotaEfetivaPercent == null) {
      return (
        <UserFeedback tone="warning" title="Alíquota do Simples não configurada">
          Sem ela, Imposto e margem ficam indisponíveis.{" "}
          <Link href="/dashboard/configuracoes/empresa" className={LINK_CLASS}>
            Configurar em Configurações › Empresa
          </Link>
        </UserFeedback>
      );
    }
    return (
      <NoteLine>
        Simples Nacional: alíquota efetiva de{" "}
        <span className="font-medium tabular-nums text-[var(--foreground)]">
          {formatFinancialPercent(data.simplesAliquotaEfetivaPercent)}
        </span>{" "}
        para todos os produtos ·{" "}
        <Link href="/dashboard/configuracoes/empresa" className={LINK_CLASS}>
          Editar em Configurações › Empresa
        </Link>
      </NoteLine>
    );
  }

  if (!data.taxReportGeneratedAt) return null;
  const { taxWindow } = data;
  return (
    <NoteLine>
      {taxWindow ? (
        <>
          Imposto: média das vendas de {formatYmdDayMonth(taxWindow.from)} a{" "}
          {formatYmdDayMonth(taxWindow.to)}
          {isTaxWindowStale(taxWindow.to)
            ? ` (as vendas depois de ${formatYmdDayMonth(taxWindow.to)} ainda não entraram)`
            : ""}{" "}
          ·{" "}
        </>
      ) : (
        <>Imposto: % do mês mais recente em que cada anúncio vendeu · </>
      )}
      <Link href="/dashboard/relatorio-tributario" className={LINK_CLASS}>
        Recalcular
      </Link>
      <PlanningInfoTrigger
        content={taxColumnExplainer(taxWindow, data.taxReportGeneratedAt)}
        label="Como o imposto é calculado"
      />
    </NoteLine>
  );
}

function NoteLine({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-[var(--muted-foreground)]">
      <Info className="size-3.5 shrink-0 opacity-70" aria-hidden />
      {children}
    </p>
  );
}
