import type { ItemBody } from "@/lib/mercadolibre/types";

/**
 * URL da melhor imagem disponível no payload do item (API ML).
 * `thumbnail` é miniatura; `pictures[].secure_url` costuma ser a foto principal
 * em resolução maior (HTTPS).
 */
export function bestItemImageUrl(item: ItemBody): string | undefined {
  const first = item.pictures?.[0];
  if (first?.secure_url) return first.secure_url;
  if (first?.url) return first.url;
  if (item.secure_thumbnail) return item.secure_thumbnail;
  return item.thumbnail;
}

function isMlImageUrl(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith("mlstatic.com");
  } catch {
    return false;
  }
}

/**
 * Troca o sufixo de tamanho da ML (-O/-F/-G/-D/-2X) por -I, a miniatura de
 * 90px (medido em dez/2026). Só para foto bem pequena; para o resto, use
 * `mlImageUrlForSize`.
 */
export function toMlListingThumbnailUrl(url: string): string {
  if (!isMlImageUrl(url)) return url;
  return url.replace(/-(O|F|G|D|2X)(\.(?:jpe?g|webp|png))(?=$|\?)/i, "-I$2");
}

/** Lado máximo e peso medidos em dez/2026, numa foto real em WebP. */
const ML_IMAGE_SUFFIX = {
  /** 320px, ~14 KB: miniatura de lista, nítida em tela retina. */
  small: "V",
  /** Até 1200px, ~56 KB: foto de destaque. */
  large: "F",
} as const;

/**
 * A mesma foto no tamanho pedido, em WebP e https. Para mostrar direto do
 * servidor do ML (`unoptimized`), sem o otimizador do `next/image`.
 */
export function mlImageUrlForSize(url: string, size: keyof typeof ML_IMAGE_SUFFIX): string {
  if (!isMlImageUrl(url)) return url;
  return url
    .replace(/^http:/, "https:")
    .replace(/-[A-Z]\.(?:jpe?g|webp|png)(?=$|\?)/i, `-${ML_IMAGE_SUFFIX[size]}.webp`);
}
