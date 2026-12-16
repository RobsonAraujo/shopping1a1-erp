import {
  catalogCompetitionUrl,
  productAdsCampaignsUrl,
  sellerListingModifyUrl,
  sellerPromotionsUrl,
} from "@/lib/mercadolibre/links/seller-listing-url";
import type { RotinaRuleKey } from "@/lib/rotina/rules/rule-registry";

/**
 * Para onde cada tarefa leva: o botão do card abre a tela do ML onde a ação é
 * feita (promoções, editor de preço, Product Ads), não a página pública do
 * anúncio — essa fica no menu ⋯.
 */

export type ActionLink = { label: string; href: string };

export type ActionLinks = { primary: ActionLink; extra: ActionLink[] };

export function buildActionLinks(args: {
  rule: RotinaRuleKey;
  mlItemId: string;
  catalogListing: boolean;
  catalogProductId: string | null;
  /** Catálogo ligado (só no "ML criou catálogo do seu anúncio"). */
  related: { mlItemId: string; catalogProductId: string | null } | null;
}): ActionLinks {
  const competition = (productId: string | null): ActionLink[] =>
    productId ? [{ label: "Ver concorrência", href: catalogCompetitionUrl(productId) }] : [];
  const editPrice: ActionLink = {
    label: "Editar preço",
    href: sellerListingModifyUrl(args.mlItemId),
  };
  const promotions: ActionLink = { label: "Abrir promoções", href: sellerPromotionsUrl() };
  const productAds: ActionLink = { label: "Abrir Product Ads", href: productAdsCampaignsUrl() };

  switch (args.rule) {
    case "catalog_losing":
    case "catalog_shared":
    case "catalog_raise_price":
      return { primary: editPrice, extra: competition(args.catalogProductId) };
    case "margin_below_min":
    case "below_pma":
      return {
        primary: editPrice,
        extra: args.catalogListing ? competition(args.catalogProductId) : [],
      };
    case "promo_missing":
    case "promo_expiring":
      return { primary: promotions, extra: [] };
    case "ads_missing":
    case "tacos_above":
      return { primary: productAds, extra: [] };
    case "catalog_takeover":
      if (!args.related) return { primary: editPrice, extra: [] };
      return {
        primary: {
          label: "Editar o catálogo",
          href: sellerListingModifyUrl(args.related.mlItemId),
        },
        extra: competition(args.related.catalogProductId),
      };
    // Parado: baixar o preço, entrar em promoção ou ligar/reforçar o ADS.
    case "no_recent_sales":
      return {
        primary: editPrice,
        extra: args.catalogListing ? competition(args.catalogProductId) : [promotions, productAds],
      };
  }
}
