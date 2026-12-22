import {
  deriveStatusFromPriceToWin,
  extractPriceToWin,
  extractSellerPrice,
  shouldRecordCatalogSnapshot,
  type CompetitionStatus,
  type LatestCatalogSnapshot,
} from "@/lib/catalog-report/catalog-competition";

/**
 * O que gravar depois de ler o `price_to_win` de um anúncio de catálogo. Puro:
 * quem lê o ML e grava é `catalog-status-refresh.ts`.
 */
export type CatalogStatusWrite = {
  mlItemId: string;
  status: CompetitionStatus;
  sellerPrice: number | null;
  priceToWin: number | null;
  catalogProductId: string | null;
  /** Snapshot só quando algo mudou (ou no primeiro do dia), para a tabela não crescer à toa. */
  recordSnapshot: boolean;
};

type ItemForPlan = {
  id: string;
  price?: unknown;
  catalog_product_id?: string | null;
};

function readCatalogProductId(
  payload: Record<string, unknown>,
  item: ItemForPlan,
): string | null {
  const fromPayload = payload.catalog_product_id;
  if (typeof fromPayload === "string" && fromPayload.trim()) return fromPayload.trim();
  const fromItem = item.catalog_product_id;
  if (typeof fromItem === "string" && fromItem.trim()) return fromItem.trim();
  return null;
}

export function planCatalogStatusWrite(args: {
  item: ItemForPlan;
  payload: Record<string, unknown>;
  latest: LatestCatalogSnapshot | null;
  polledAt: Date;
  timeZone: string;
}): CatalogStatusWrite {
  const { item, payload, latest, polledAt, timeZone } = args;
  const status = deriveStatusFromPriceToWin(payload);
  const priceToWin = extractPriceToWin(payload);
  const sellerPrice = extractSellerPrice(payload, item);
  return {
    mlItemId: item.id,
    status,
    sellerPrice,
    priceToWin,
    catalogProductId: readCatalogProductId(payload, item),
    recordSnapshot: shouldRecordCatalogSnapshot({
      latest,
      polledAt,
      status,
      sellerPrice,
      priceToWin,
      timeZone,
    }),
  };
}
