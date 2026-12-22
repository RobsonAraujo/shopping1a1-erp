import { NextRequest, NextResponse } from "next/server";
import {
  pollCatalogCompetitionForSeller,
  resolvePayingOrgSellersForCronBatch,
} from "@/lib/catalog-report/catalog-competition-poll";
import { recordCatalogPollRun } from "@/lib/catalog-report/catalog-competition-poll-stats";
import { resolveSellerAccessToken } from "@/lib/mercadolibre/account/persist-seller-tokens";
import { logServerError } from "@/lib/infra/server-public-error";
import { authorizeBearerSecret } from "@/lib/api/api-auth";
import { prisma } from "@/lib/db/db";
import { catalogCompetitionConfig } from "@/config/catalog-competition";

/**
 * Alimenta só o Relatório de catálogo, que está desligado
 * (`catalogCompetitionConfig.reportEnabled`). Desligado, responde
 * `{ ok: true, disabled: true }` sem chamar o ML: o job do cron-job.org pode
 * continuar batendo aqui sem custo até ser desligado. As Ações do dia não
 * dependem deste cron: leem o status no próprio "Atualizar".
 *
 * Ligado, roda 1x/hora e processa um lote pequeno de sellers pagantes por
 * execução (os mais atrasados primeiro). Esse desenho não escala e parou em
 * produção (o cursor só é gravado no `finally`, que não roda em timeout).
 * Antes de religar, siga docs/plans/catalog-report-religar.md.
 */
const CRON_BATCH_SIZE = 10;

export async function POST(request: NextRequest) {
  if (!authorizeBearerSecret(request, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!catalogCompetitionConfig.reportEnabled) {
    return NextResponse.json({ ok: true, disabled: true });
  }

  const sellers = await resolvePayingOrgSellersForCronBatch(CRON_BATCH_SIZE);
  if (sellers.length === 0) {
    return NextResponse.json({ ok: true, processedSellers: 0, results: [] });
  }

  const results: Array<{
    mlUserId: number;
    organizationId: string;
    ok: boolean;
    checked?: number;
    changed?: number;
    error?: string;
  }> = [];

  for (const { mlUserId, organizationId } of sellers) {
    try {
      const token = await resolveSellerAccessToken(mlUserId);
      if (!token) {
        results.push({
          mlUserId,
          organizationId,
          ok: false,
          error: "no_valid_token",
        });
        continue;
      }

      const result = await pollCatalogCompetitionForSeller(
        token,
        mlUserId,
        organizationId,
        "cron",
      );

      await recordCatalogPollRun({
        organizationId,
        source: "cron",
        itemsChecked: result.checked,
        itemsChanged: result.changed,
        ok: result.errors.length === 0,
        errorSummary:
          result.errors.length > 0 ? result.errors.slice(0, 5).join("; ") : null,
      });

      results.push({
        mlUserId,
        organizationId,
        ok: result.errors.length === 0,
        checked: result.checked,
        changed: result.changed,
      });
    } catch (e) {
      logServerError(`api/cron/catalog-competition seller=${mlUserId}`, e);
      results.push({
        mlUserId,
        organizationId,
        ok: false,
        error: e instanceof Error ? e.message : "cron_failed",
      });
    } finally {
      // Atualiza mesmo em erro — um seller com falha não deve travar a
      // rotação e ficar sempre em primeiro no próximo lote.
      await prisma.organizationMlSeller
        .update({
          where: { organizationId_mlUserId: { organizationId, mlUserId } },
          data: { lastCatalogCronPolledAt: new Date() },
        })
        .catch((e) =>
          logServerError(
            `api/cron/catalog-competition update-cursor seller=${mlUserId}`,
            e,
          ),
        );
    }
  }

  return NextResponse.json({
    ok: results.every((r) => r.ok),
    processedSellers: results.length,
    results,
  });
}
