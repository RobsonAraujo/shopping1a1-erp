import {
  DEFAULT_PRODUCT_SITUATION,
  PRODUCT_SITUATIONS,
  type ProductSituation,
} from "@/lib/products/product-list-filters";

/** Parâmetro da URL de Meus Produtos com a situação ligada: outras telas
 *  abrem a lista já filtrada. */
export const PRODUCT_SITUATION_PARAM = "situacao";

const PRODUCTS_PATH = "/dashboard/produtos";

/** Link para Meus Produtos já filtrado (ex.: "produtos com custo a revisar" no Início). */
export function productsPageHref(situation: ProductSituation): string {
  return situation === DEFAULT_PRODUCT_SITUATION
    ? PRODUCTS_PATH
    : `${PRODUCTS_PATH}?${PRODUCT_SITUATION_PARAM}=${situation}`;
}

/** `?situacao=` da URL → situação (valor desconhecido cai em "Ativos"). */
export function parseSituationParam(
  raw: string | string[] | null | undefined,
): ProductSituation {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (
    PRODUCT_SITUATIONS.find((situation) => situation === value) ??
    DEFAULT_PRODUCT_SITUATION
  );
}
