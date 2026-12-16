/** Endereço da página do anúncio na Maipo (não confundir com o permalink do ML). */
export function itemPageHref(mlItemId: string): string {
  return `/dashboard/anuncios/${encodeURIComponent(mlItemId)}`;
}
