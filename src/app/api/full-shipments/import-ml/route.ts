import { NextRequest, NextResponse } from "next/server";
import { importFullCollectChargesFromBilling } from "@/lib/envios-full/full-shipment-data";
import { MlApiFetchError } from "@/lib/mercadolibre/fetch-with-retry";
import { routeErrorResponse } from "@/lib/infra/server-public-error";
import { requireOrganization } from "@/lib/api/api-auth";
import { parseJsonBody, yearMonthSchema } from "@/lib/api/api-validation";

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const auth = await requireOrganization();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }

  const parsedBody = await parseJsonBody(request, yearMonthSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const { year, month } = parsedBody.data;

  try {
    const result = await importFullCollectChargesFromBilling(
      auth.ctx.token,
      auth.ctx.userId,
      auth.ctx.organizationId,
      year,
      month,
    );

    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof MlApiFetchError) {
      return NextResponse.json(
        {
          error:
            "API do Mercado Livre indisponível no momento. Aguarde alguns segundos e tente novamente.",
        },
        { status: 502 },
      );
    }
    return routeErrorResponse(e, "api/full-shipments/import-ml POST", "full_shipments_import_failed", 502);
  }
}
