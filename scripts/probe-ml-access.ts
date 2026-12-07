/**
 * Sondagem (só leitura) do 403 do Mercado Livre: separa "token morto" de
 * "permissão funcional faltando no app".
 *
 * O ML responde o mesmo `403 PolicyAgent PA_UNAUTHORIZED_RESULT_FROM_POLICIES`
 * nos dois casos. `/users/me` não depende de permissão funcional:
 *  - `/users/me` 200 e outra área 403 → falta a permissão daquela área no DevCenter;
 *  - tudo 403, `/users/me` inclusive → o token foi invalidado no ML.
 *
 * Usa o access token salvo em `ml_seller_credentials` (o último renovado) e
 * NÃO renova: o refresh token do ML é de uso único, e gastá-lo aqui derrubaria
 * a sessão de quem divide o mesmo token. Imprime só status e código de erro,
 * nunca o corpo das respostas (pedidos trazem dado de comprador).
 *
 * Uso:
 *   npx tsx scripts/probe-ml-access.ts
 *   npx tsx scripts/probe-ml-access.ts --seller=123456789
 *
 * Grava o resumo em `tmp/probe-ml-access.json`.
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { prisma } from "../src/lib/db/db";
import { decryptAppSecret } from "../src/lib/infra/app-secret-crypto";
import { getMercadoLibreConfig } from "../src/lib/mercadolibre/config";
import { fromDbSellerId, toDbSellerId } from "../src/lib/mercadolibre/account/seller-id";
import { billingPeriodKey } from "../src/lib/mercadolibre/billing/billing-shared";
import { asRecord, getJson } from "./probe-ml-shared";

type Check = { area: string; path: string; headers?: Record<string, string> };
type CheckResult = { area: string; path: string; status: number; error: string | null };

function sellerArg(): number | undefined {
  const raw = process.argv.find((a) => a.startsWith("--seller="))?.slice("--seller=".length);
  const id = raw ? Number(raw) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

/** Só os campos de erro do ML: o resto do corpo pode ter dado de comprador. */
function errorSummary(status: number, body: unknown): string | null {
  if (status >= 200 && status < 300) return null;
  const record = asRecord(body);
  if (!record) return typeof body === "string" ? body.slice(0, 120) : "sem corpo";
  const parts = ["blocked_by", "code", "error", "message"]
    .map((key) => record[key])
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  return parts.length > 0 ? parts.join(" · ") : "sem código de erro";
}

/**
 * De qual app é o token (o 2º pedaço de `APP_USR-<app>-…`) e o que o ML diz
 * da autorização que o vendedor deu ao app: data e escopos. Se o 403 continua
 * com uma autorização criada depois de salvar as permissões, o problema não
 * é autorização velha.
 */
async function describeGrant(apiBase: string, token: string, sellerId: number, clientId: string | undefined) {
  const tokenAppId = token.split("-")[1] ?? null;
  const { status, body } = await getJson(`${apiBase}/users/${sellerId}/applications`, token);
  if (status !== 200 || !Array.isArray(body)) {
    return { tokenAppId, status, entry: null, summary: `HTTP ${status} ${errorSummary(status, body) ?? "formato inesperado"}` };
  }
  const match = body
    .map(asRecord)
    .find((app) => app && String(app.app_id ?? app.id ?? "") === String(clientId ?? ""));
  if (!match) {
    return { tokenAppId, status, entry: null, summary: `nenhuma autorização para o app ${clientId ?? "?"} (${body.length} apps autorizados)` };
  }
  const entry = { date_created: match.date_created ?? null, scopes: match.scopes ?? null, fields: Object.keys(match) };
  // As permissões funcionais do DevCenter chegam como `urn:ml:…`. Sem nenhuma,
  // o link de login estreitou a autorização (`scope` na URL, dez/2026).
  const narrowed = Array.isArray(entry.scopes) && !entry.scopes.some((s) => String(s).startsWith("urn:ml:"));
  const warning = narrowed ? " · SEM permissões funcionais (urn:ml:): o link de login estreitou a autorização" : "";
  return { tokenAppId, status, entry, narrowed, summary: `criada em ${String(entry.date_created)} · escopos ${JSON.stringify(entry.scopes)}${warning}` };
}

async function main() {
  const wanted = sellerArg();
  const cred = await prisma.mlSellerCredentials.findFirst({
    where: wanted ? { mlUserId: toDbSellerId(wanted) } : undefined,
    orderBy: { updatedAt: "desc" },
  });
  if (!cred?.accessEnc || !cred.accessExpiresAt) {
    console.log("Nenhum access token salvo no banco para este vendedor.");
    return;
  }
  const sellerId = fromDbSellerId(cred.mlUserId);
  const minutesLeft = Math.round((cred.accessExpiresAt.getTime() - Date.now()) / 60_000);
  console.log(`Vendedor ${sellerId} · token renovado em ${cred.updatedAt.toISOString()} · vence em ${minutesLeft} min · refresh token salvo: ${cred.refreshEnc ? "sim" : "NÃO"}`);
  if (minutesLeft <= 0) {
    console.log("O token salvo já venceu. A sondagem não renova (gastaria o refresh token). Entre de novo no app e rode outra vez.");
    return;
  }
  const token = decryptAppSecret(cred.accessEnc);
  const { apiBase, clientId } = getMercadoLibreConfig();
  const grant = await describeGrant(apiBase, token, sellerId, clientId);
  console.log(`App do token: ${grant.tokenAppId ?? "?"} · app do ambiente: ${clientId ?? "?"} · ${grant.tokenAppId === clientId ? "iguais" : "DIFERENTES"}`);
  console.log(`Autorização do vendedor no app (ML): ${grant.summary}\n`);

  const now = new Date();
  const lastMonthKey = billingPeriodKey(now.getFullYear(), now.getMonth() === 0 ? 12 : now.getMonth());
  const checks: Check[] = [
    { area: "conta (sem permissão funcional)", path: "/users/me" },
    { area: "anúncios", path: `/users/${sellerId}/items/search?limit=1` },
    { area: "vendas", path: `/orders/search?seller=${sellerId}&limit=1` },
    { area: "faturamento", path: `/billing/integration/periods/key/${lastMonthKey}/summary/details?group=ML&document_type=BILL` },
    { area: "publicidade (ADS)", path: "/advertising/advertisers?product_id=PADS", headers: { "api-version": "2" } },
  ];

  const results: CheckResult[] = [];
  for (const check of checks) {
    const { status, body } = await getJson(`${apiBase}${check.path}`, token, check.headers);
    results.push({ area: check.area, path: check.path.split("?")[0], status, error: errorSummary(status, body) });
  }

  // Anúncios de verdade para testar o multiget, as promoções e o estoque do
  // Full (que só aceita consulta por `inventory_id`).
  const search = await getJson(`${apiBase}/users/${sellerId}/items/search?limit=20`, token);
  const found = asRecord(search.body)?.results;
  const itemIds = Array.isArray(found) ? found.filter((id): id is string => typeof id === "string") : [];
  if (itemIds.length > 0) {
    const bulk = await getJson(`${apiBase}/items/bulk?ids=${itemIds.join(",")}`, token);
    results.push({ area: "anúncio (multiget)", path: "/items/bulk", status: bulk.status, error: errorSummary(bulk.status, bulk.body) });

    const promo = await getJson(`${apiBase}/seller-promotions/items/${itemIds[0]}?app_version=v2`, token);
    results.push({ area: "promoções", path: "/seller-promotions/items/{id}", status: promo.status, error: errorSummary(promo.status, promo.body) });

    const inventoryId = (Array.isArray(bulk.body) ? bulk.body : [])
      .map((entry) => asRecord(asRecord(entry)?.body)?.inventory_id)
      .find((id): id is string => typeof id === "string" && id.length > 0);
    if (inventoryId) {
      const full = await getJson(`${apiBase}/inventories/${encodeURIComponent(inventoryId)}/stock/fulfillment`, token);
      results.push({ area: "Full", path: "/inventories/{id}/stock/fulfillment", status: full.status, error: errorSummary(full.status, full.body) });
    } else {
      console.log("Nenhum anúncio Full entre os 20 primeiros: o Full não foi testado.");
    }
  }

  for (const r of results) {
    console.log(`${String(r.status).padEnd(4)} ${r.area.padEnd(32)} ${r.path}${r.error ? `  → ${r.error}` : ""}`);
  }
  const me = results[0];
  const verdict =
    me.status === 200
      ? results.some((r) => r.status === 403)
        ? "narrowed" in grant && grant.narrowed
          ? "Token vivo, mas a autorização não tem as permissões funcionais (nenhum urn:ml:). O link de login estreitou a autorização: entre de novo pelo link corrigido ou use Reconectar Mercado Livre."
          : "Token vivo. As áreas com 403 estão sem permissão funcional no app (DevCenter)."
        : "Token vivo e nenhuma área bloqueada: o token do banco funciona. Se o navegador ainda dá 403, o cookie tem outro token."
      : "Token morto: o ML recusa até /users/me. Ele foi invalidado (renovação em outro ambiente, troca do secret ou revogação).";
  console.log(`\n${verdict}`);

  mkdirSync("tmp", { recursive: true });
  writeFileSync(
    "tmp/probe-ml-access.json",
    JSON.stringify({ sellerId, tokenUpdatedAt: cred.updatedAt, minutesLeft, hasRefreshToken: Boolean(cred.refreshEnc), grant, results, verdict }, null, 2),
  );
  console.log("Resumo gravado em tmp/probe-ml-access.json");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
