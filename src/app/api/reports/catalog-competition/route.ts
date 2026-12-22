import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/db";
import { getCatalogPollStats } from "@/lib/catalog-report/catalog-competition-poll-stats";
import { apiErrorPayload, logServerError } from "@/lib/infra/server-public-error";
import { requireOrganization } from "@/lib/api/api-auth";
import { loadListingGroups } from "@/lib/products/listing-groups/listing-groups";
import { groupCatalogReportRows } from "@/lib/catalog-report/catalog-report-groups";
import { catalogReportDisabledResponse } from "@/lib/catalog-report/catalog-report-disabled";

export async function GET() {
  const auth = await requireOrganization();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }
  const disabled = catalogReportDisabledResponse();
  if (disabled) return disabled;

  try {
    const [listings, pollStats] = await Promise.all([
      prisma.listing.findMany({
        // Só o que está no ar (ativo ou pausado): encerrado, inativo e
        // excluído não são mais disputa de catálogo. O poll corrige o status
        // dos que saíram da listagem do ML.
        where: {
          organizationId: auth.ctx.organizationId,
          catalogListing: true,
          mlStatus: { in: ["active", "paused"] },
        },
        select: {
          mlItemId: true,
          titleSnapshot: true,
          skuSnapshot: true,
          imageUrlSnapshot: true,
          mlStatus: true,
          catalogStatus: true,
          catalogSellerPrice: true,
          catalogPriceToWin: true,
          catalogPolledAt: true,
          listingTypeId: true,
        },
      }),
      getCatalogPollStats(auth.ctx.organizationId),
    ]);

    // Opções de venda: uma linha por produto, com as opções dentro.
    const groups = await loadListingGroups(auth.ctx.organizationId);
    const items = groupCatalogReportRows(
      listings.map((listing) => ({
        mlItemId: listing.mlItemId,
        titleSnapshot: listing.titleSnapshot,
        skuSnapshot: listing.skuSnapshot,
        imageUrlSnapshot: listing.imageUrlSnapshot,
        mlStatus: listing.mlStatus,
        catalogStatus: listing.catalogStatus,
        catalogSellerPrice: listing.catalogSellerPrice
          ? Number(listing.catalogSellerPrice)
          : null,
        catalogPriceToWin: listing.catalogPriceToWin
          ? Number(listing.catalogPriceToWin)
          : null,
        catalogPolledAt: listing.catalogPolledAt?.toISOString() ?? null,
        listingTypeId: listing.listingTypeId,
      })),
      groups,
    )
      .sort((a, b) => {
        const skuA = (a.skuSnapshot ?? a.titleSnapshot ?? a.mlItemId).toLowerCase();
        const skuB = (b.skuSnapshot ?? b.titleSnapshot ?? b.mlItemId).toLowerCase();
        return skuA.localeCompare(skuB, "pt-BR");
      });

    return NextResponse.json({ items, pollStats });
  } catch (e) {
    logServerError("api/reports/catalog-competition", e);
    return NextResponse.json(apiErrorPayload(e, "catalog_report_failed"), {
      status: 502,
    });
  }
}
