import { NextRequest, NextResponse } from "next/server";
import { loadPromotionSummary } from "@/lib/home/widgets/promotion-summary-data";
import { loadOperationalSettings } from "@/lib/configuracoes/operational-settings";
import { requireOrganization } from "@/lib/api/api-auth";
import { apiErrorPayload, logServerError } from "@/lib/infra/server-public-error";

// Varre todos os anúncios ativos com 1-2 chamadas ao ML por anúncio — sem isso
// estourava o timeout padrão do host e a home ficava sem o bloco de promoções.
export const maxDuration = 300;

function parseExpiringSoonDays(
  value: string | null,
  defaultDays: number,
): number {
  if (!value) return defaultDays;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 30) {
    return defaultDays;
  }
  return parsed;
}

export async function GET(request: NextRequest) {
  const auth = await requireOrganization();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }
  const { token, userId, organizationId } = auth.ctx;

  const operationalSettings = await loadOperationalSettings(organizationId);
  const expiringSoonDays = parseExpiringSoonDays(
    request.nextUrl.searchParams.get("days"),
    operationalSettings.promotionExpiringSoonDays,
  );

  try {
    const payload = await loadPromotionSummary(token, userId, {
      expiringSoonDays,
      monitor: {
        own: operationalSettings.promotionMonitorOwnListings,
        catalog: operationalSettings.promotionMonitorCatalogListings,
      },
      organizationId,
    });
    return NextResponse.json(payload);
  } catch (e) {
    logServerError("api/dashboard/summary/promotions GET", e);
    return NextResponse.json(apiErrorPayload(e, "promotion_summary_failed"), {
      status: 502,
    });
  }
}
