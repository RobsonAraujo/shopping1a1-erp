/**
 * Fase 0 das opções de venda — como o catálogo trata as opções (Clássico,
 * Premium…) do mesmo produto físico. Só leitura: faz apenas GETs no ML e
 * lê o banco (o token pode ser renovado no caminho, como nos outros probes).
 *
 * Para cada produto físico (UP) com 2+ anúncios de catálogo:
 *  - `/items/bulk`: status, preço, tipo, `catalog_product_id`, UP de cada opção;
 *  - `/items/{id}/price_to_win` (v1, a que a Maipo usa) e `?version=v2` (a da
 *    documentação), no mesmo minuto: status de cada opção, preço p/ ganhar e
 *    quem ganha;
 *  - `/products/{catalog_product_id}/items`: as opções aparecem como ofertas
 *    separadas? (desde 12/2026 responde 403 PolicyAgent)
 *  - `/products/{catalog_product_id}`: `buy_box_winner`.
 *
 * Responde: as opções concorrem separadas? Uma opção "perde" para a outra
 * opção do mesmo produto (o que tornaria falso o "Catálogo perdendo")? A v1 e
 * a v2 dizem a mesma coisa para o Premium?
 *
 * `--seller=<ml_user_id>` é obrigatório: num banco com várias lojas o script
 * não escolhe a credencial sozinho (usaria o token de outro cliente).
 *
 * Uso:
 *   npx tsx scripts/probe-sale-options-catalog.ts --seller=123            # até 3 produtos do banco
 *   npx tsx scripts/probe-sale-options-catalog.ts --seller=123 --max=6
 *   npx tsx scripts/probe-sale-options-catalog.ts --seller=123 MLBU3422758961 MLBU4047495244
 *   DOTENV_CONFIG_PATH=.env.production.local npx tsx scripts/probe-sale-options-catalog.ts --seller=123 …
 *
 * Grava o JSON completo em `tmp/probe-sale-options-catalog.json`.
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/lib/db/db";
import { getMercadoLibreConfig } from "../src/lib/mercadolibre/config";
import { resolveSellerAccessToken } from "../src/lib/mercadolibre/account/persist-seller-tokens";
import { toDbSellerId } from "../src/lib/mercadolibre/account/seller-id";

type FetchResult = { status: number; body: unknown };
type Json = Record<string, unknown>;

async function fetchJson(url: string, accessToken: string): Promise<FetchResult> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const text = await res.text();
  try {
    return { status: res.status, body: JSON.parse(text) };
  } catch {
    return { status: res.status, body: text };
  }
}

function asRecord(value: unknown): Json | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Json)
    : null;
}

function argNumber(name: string, fallback: number): number {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  const n = hit ? Number(hit.slice(name.length + 3)) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function argSellerId(): number | null {
  const hit = process.argv.find((a) => a.startsWith("--seller="));
  const n = hit ? Number(hit.slice("--seller=".length)) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function summarizePriceToWin(result: FetchResult) {
  const body = asRecord(result.body);
  const winner = asRecord(body?.winner);
  return {
    http: result.status,
    status: body?.status,
    priceToWin: body?.price_to_win,
    winnerItemId: winner?.item_id ?? null,
    winnerPrice: winner?.price ?? null,
  };
}

function describePriceToWin(label: string, ptw: ReturnType<typeof summarizePriceToWin>): string {
  return `${label} HTTP ${ptw.http} status=${String(ptw.status)} p/ ganhar=${String(ptw.priceToWin ?? "—")} winner=${String(ptw.winnerItemId ?? "—")} a ${String(ptw.winnerPrice ?? "—")}`;
}

async function main() {
  const mlUserId = argSellerId();
  if (mlUserId === null) {
    console.error(
      "Passe --seller=<ml_user_id> (o ID de vendedor da loja no ML). Com várias lojas no banco, o script não escolhe sozinho.",
    );
    process.exit(1);
  }
  const seller = await prisma.organizationMlSeller.findUnique({
    where: { mlUserId: toDbSellerId(mlUserId) },
    select: { organizationId: true },
  });
  if (!seller) {
    console.error("Seller sem organização:", mlUserId);
    process.exit(1);
  }
  const accessToken = await resolveSellerAccessToken(mlUserId);
  if (!accessToken) {
    console.error("Não consegui um access token para o seller", mlUserId);
    process.exit(1);
  }
  const { organizationId } = seller;
  const { apiBase } = getMercadoLibreConfig();

  let ups = process.argv.slice(2).filter((a) => a.startsWith("MLBU"));
  if (ups.length === 0) {
    const catalogListings = await prisma.listing.findMany({
      where: { organizationId, catalogListing: true, userProductId: { not: null }, mlStatus: "active" },
      select: { userProductId: true },
    });
    const count = new Map<string, number>();
    for (const row of catalogListings) {
      const up = row.userProductId as string;
      count.set(up, (count.get(up) ?? 0) + 1);
    }
    ups = [...count.entries()]
      .filter(([, n]) => n > 1)
      .map(([up]) => up)
      .slice(0, argNumber("max", 3));
  }
  if (ups.length === 0) {
    console.error("Nenhum produto com 2+ anúncios de catálogo ativos no banco. Passe os UPs.");
    process.exit(1);
  }

  const report: Json = { probedAt: new Date().toISOString(), mlUserId, groups: [] as unknown[] };
  const summary: string[] = [];

  for (const up of ups) {
    const listings = await prisma.listing.findMany({
      where: { organizationId, userProductId: up },
      select: { mlItemId: true },
      orderBy: { createdAt: "asc" },
    });
    const ids = listings.map((l) => l.mlItemId);
    console.log(`\n=== ${up}: ${ids.join(", ")}`);

    const bulk = await fetchJson(`${apiBase}/items/bulk?ids=${ids.join(",")}`, accessToken);
    const items = (Array.isArray(bulk.body) ? bulk.body : [])
      .map((entry) => asRecord(asRecord(entry)?.body))
      .filter((b): b is Json => b !== null);

    const options: Json[] = [];
    const productIds = new Set<string>();
    for (const item of items) {
      const id = String(item.id);
      // v1 (a que a Maipo lê) e v2 (a da documentação) no mesmo minuto.
      const [ptwV1Raw, ptwV2Raw] = await Promise.all([
        fetchJson(`${apiBase}/items/${id}/price_to_win`, accessToken),
        fetchJson(`${apiBase}/items/${id}/price_to_win?version=v2`, accessToken),
      ]);
      const ptwV1 = summarizePriceToWin(ptwV1Raw);
      const ptwV2 = summarizePriceToWin(ptwV2Raw);
      const productId = typeof item.catalog_product_id === "string" ? item.catalog_product_id : null;
      if (productId) productIds.add(productId);
      const option = {
        id,
        listingType: item.listing_type_id,
        status: item.status,
        price: item.price,
        catalogListing: item.catalog_listing,
        catalogProductId: productId,
        userProductId: item.user_product_id,
        availableQuantity: item.available_quantity,
        priceToWinV1: ptwV1,
        priceToWin: ptwV2,
        // Resposta inteira (boosts, reason): seller e preços, sem dado de comprador.
        raw: { v1: ptwV1Raw.body, v2: ptwV2Raw.body },
      };
      options.push(option);
      const isSibling = (winnerId: unknown) =>
        typeof winnerId === "string" && ids.includes(winnerId) && winnerId !== id;
      const winnerIsSibling = isSibling(ptwV1.winnerItemId) || isSibling(ptwV2.winnerItemId);
      console.log(
        `  ${id} ${String(item.listing_type_id)} ${String(item.status)} R$ ${String(item.price)}${winnerIsSibling ? " (VENCEDOR = A OUTRA OPÇÃO)" : ""}\n` +
          `    ${describePriceToWin("v1", ptwV1)}\n` +
          `    ${describePriceToWin("v2", ptwV2)}`,
      );
      summary.push(
        `${up} ${id} ${String(item.listing_type_id)}: v1 ${String(ptwV1.status)} p/ ganhar ${String(ptwV1.priceToWin ?? "—")} · v2 ${String(ptwV2.status)} p/ ganhar ${String(ptwV2.priceToWin ?? "—")}${winnerIsSibling ? " — perde para a outra opção" : ""}`,
      );
    }

    const products: Json[] = [];
    for (const productId of productIds) {
      const page = await fetchJson(`${apiBase}/products/${productId}/items?offset=0`, accessToken);
      const results = Array.isArray(asRecord(page.body)?.results) ? (asRecord(page.body)!.results as unknown[]) : [];
      const own = results
        .map((r) => asRecord(r))
        .filter((r): r is Json => r !== null && String(r.seller_id) === String(mlUserId))
        .map((r) => ({ itemId: r.item_id, price: r.price, listingType: r.listing_type_id }));
      const product = await fetchJson(`${apiBase}/products/${productId}`, accessToken);
      const buyBox = asRecord(asRecord(product.body)?.buy_box_winner);
      console.log(
        `  /products/${productId}/items HTTP ${page.status}: ${results.length} ofertas, minhas=${JSON.stringify(own)} · buy_box_winner=${String(buyBox?.item_id ?? "—")}`,
      );
      summary.push(`${up} catálogo ${productId}: ${own.length} oferta(s) minha(s) na lista (${own.map((o) => String(o.itemId)).join(", ")}); buy box ${String(buyBox?.item_id ?? "—")}`);
      products.push({ productId, offersHttp: page.status, offers: results.length, ownOffers: own, buyBoxWinner: buyBox });
    }

    (report.groups as unknown[]).push({ up, ids, options, products });
  }

  const outDir = join(process.cwd(), "tmp");
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "probe-sale-options-catalog.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`\nResumo:\n${summary.map((s) => `- ${s}`).join("\n")}`);
  console.log(`\nJSON completo em: ${outPath}`);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
