import { NextResponse } from "next/server";
import { catalogCompetitionConfig } from "@/config/catalog-competition";

/**
 * Com o Relatório de catálogo desligado (`reportEnabled: false`), as rotas
 * dele respondem 404, como se não existissem. As Ações do dia não dependem
 * delas: leem o status no próprio "Atualizar".
 * Como religar: docs/plans/catalog-report-religar.md.
 */
export function catalogReportDisabledResponse(
  reportEnabled: boolean = catalogCompetitionConfig.reportEnabled,
): NextResponse | null {
  if (reportEnabled) return null;
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}
