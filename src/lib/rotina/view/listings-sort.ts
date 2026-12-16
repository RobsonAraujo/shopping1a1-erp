import type { CatalogLiveStatus } from "@/lib/rotina/types";
import type { RotinaListingRow } from "@/lib/rotina/view/view";

/**
 * Ordem da tabela "Anúncios" das Ações do dia. Puro: a tabela só escolhe a
 * coluna. `null` = sem valor, e a tabela deixa no fim nas duas direções.
 */

/** `impact` é a ordem padrão (sem cabeçalho); as outras são colunas. */
export type RotinaListingSortKey =
  | "impact"
  | "price"
  | "mc"
  | "afterAds"
  | "floor"
  | "maxDiscount"
  | "ads"
  | "catalog"
  | "actions";

/**
 * Colunas da tabela que ordenam ao clicar, na ordem da tela. A dica explica a
 * ordem quando ela não é óbvia (ADS, Catálogo).
 */
export const ROTINA_LISTING_SORT_COLUMNS: readonly {
  key: RotinaListingSortKey;
  label: string;
  align: "left" | "right";
  hint?: string;
}[] = [
  { key: "price", label: "Preço", align: "right" },
  { key: "mc", label: "MC", align: "right" },
  {
    key: "afterAds",
    label: "Após ADS",
    align: "right",
    hint: "Com o TACOS dos últimos 7 dias, da atualização. No Simular dá para testar com o de hoje.",
  },
  { key: "floor", label: "Mínimo", align: "right" },
  { key: "maxDiscount", label: "Desc. máx.", align: "right" },
  {
    key: "ads",
    label: "ADS",
    align: "left",
    hint: "Ordena pelo TACOS dos últimos 7 dias (ex.: 12% vem antes de 3%). Quem está sem ADS ativo fica no fim.",
  },
  {
    key: "catalog",
    label: "Catálogo",
    align: "left",
    hint: "No primeiro clique, perdendo vem antes de dividindo e de ganhando. Anúncio fora do catálogo fica no fim.",
  },
  { key: "actions", label: "Ações", align: "right" },
];

/** Quanto o anúncio fatura por dia: o que mais pesa vem primeiro. */
export function listingImpact(row: Pick<RotinaListingRow, "unitsPerDay" | "salePrice">): number {
  return (row.unitsPerDay ?? 0) * row.salePrice;
}

/** Maior = mais urgente: no primeiro clique (decrescente), perdendo vem antes. */
const CATALOG_RANK: Record<Exclude<CatalogLiveStatus, "unknown">, number> = {
  losing: 3,
  shared: 2,
  winning: 1,
};

export function rotinaListingSortValue(
  row: RotinaListingRow,
  key: RotinaListingSortKey,
): number | null {
  switch (key) {
    case "impact":
      return listingImpact(row);
    case "price":
      return row.salePrice;
    case "mc":
      return row.marginPercent;
    case "afterAds":
      return row.marginAfterAdsPercent;
    case "floor":
      return row.floor.effectivePrice;
    case "maxDiscount":
      return row.floor.maxDiscountPercent;
    case "ads":
      // Como a célula: o TACOS só aparece com ADS ativo.
      return row.adsLabel === "ADS ativo" ? row.tacosPercent : null;
    case "catalog":
      return row.catalogStatus && row.catalogStatus !== "unknown"
        ? CATALOG_RANK[row.catalogStatus]
        : null;
    case "actions":
      return row.openActions;
  }
}
