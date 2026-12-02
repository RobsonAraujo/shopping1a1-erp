import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/shared/navigation/Breadcrumbs";
import { StockCountDetailView } from "@/components/stock/counts/StockCountDetailView";
import { TutorialAutoStart } from "@/components/tutorials/TutorialAutoStart";
import { getOrganizationContext } from "@/lib/organizations/context";
import { loadStockCount } from "@/lib/stock/counts/stock-counts";
import { loadStockSettings } from "@/lib/stock/stock-page-data";
import { loadSeenTutorialVersion } from "@/lib/tutorials/tutorial-views-data";

export const metadata: Metadata = {
  title: "Inventário",
};

export default async function StockCountPage({ params }: { params: Promise<{ countId: string }> }) {
  const orgContext = await getOrganizationContext();
  if (orgContext.status !== "active") return null;
  const organizationId = orgContext.organization.id;
  if (!(await loadStockSettings(organizationId))) redirect("/dashboard/inventory");

  const { countId } = await params;
  const [count, seenTourVersion] = await Promise.all([
    loadStockCount(organizationId, countId),
    loadSeenTutorialVersion(organizationId, orgContext.mlUserId, "estoque-inventario"),
  ]);
  if (!count) notFound();

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Estoque", href: "/dashboard/inventory" },
          { label: "Inventário", href: "/dashboard/inventory/inventario" },
          { label: "Contagem" },
        ]}
      />
      <StockCountDetailView count={count} companyName={orgContext.organization.name} />
      {/* Sozinho só com a contagem aberta; pelo link ou "Ver o tour", sempre. */}
      <Suspense fallback={null}>
        <TutorialAutoStart
          tutorialKey="estoque-inventario"
          seenVersion={seenTourVersion}
          auto={count.status === "counting"}
        />
      </Suspense>
    </div>
  );
}
