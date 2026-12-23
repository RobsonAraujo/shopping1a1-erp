/**
 * Peças comuns das sondagens do Full (só leitura). Não é um script: os
 * `probe-*` importam daqui.
 */
import { prisma } from "../src/lib/db/db";
import { getMercadoLibreConfig } from "../src/lib/mercadolibre/config";
import { resolveSellerAccessToken } from "../src/lib/mercadolibre/account/persist-seller-tokens";
import { fromDbSellerId } from "../src/lib/mercadolibre/account/seller-id";
import { billingPeriodKey } from "../src/lib/mercadolibre/billing/billing-shared";

export type Json = Record<string, unknown>;

export function asRecord(value: unknown): Json | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Json)
    : null;
}

/** Sem resposta depois disto, a chamada é refeita (uma conexão presa não trava a sondagem). */
const REQUEST_TIMEOUT_MS = 30_000;

/**
 * GET com espera no limite de requisições. O faturamento devolve o 429
 * embrulhado num 400 ("Http status error with code 429"). Cada espera é
 * impressa: sondagem parada sem aviso parece travada.
 */
export async function getJson(
  url: string,
  token: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; body: unknown }> {
  const path = new URL(url).pathname;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const wait = 3000 * (attempt + 1);
    let res: Response;
    let text: string;
    try {
      res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, ...headers },
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      text = await res.text();
    } catch (err) {
      const reason = err instanceof Error ? err.name : "erro";
      console.log(`     … ${path}: sem resposta (${reason}); nova tentativa em ${wait / 1000}s`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    const throttled = res.status === 429 || res.status >= 500 || (res.status === 400 && text.includes("429"));
    if (throttled) {
      console.log(`     … ${path}: o ML pediu para esperar (HTTP ${res.status}); nova tentativa em ${wait / 1000}s`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    try {
      return { status: res.status, body: JSON.parse(text) };
    } catch {
      return { status: res.status, body: text };
    }
  }
  return { status: 0, body: "falhou após 6 tentativas" };
}

/** Linha do faturamento do Full que cita um envio (`inbound_id`). */
export type InboundLine = {
  inboundId: string;
  inventoryId: string;
  quantity: number;
  date: string | null;
  itemId: string | null;
  type: string | null;
};

/** Linhas do faturamento do Full (`.../group/ML/full/details`) de um mês que citam um envio. */
export async function fullBillingLines(token: string, year: number, month: number): Promise<InboundLine[]> {
  const { apiBase } = getMercadoLibreConfig();
  const key = billingPeriodKey(year, month);
  const out: InboundLine[] = [];
  let fromId = 0;
  for (let page = 0; page < 30; page += 1) {
    const u = new URL(`${apiBase}/billing/integration/periods/key/${key}/group/ML/full/details`);
    u.searchParams.set("document_type", "BILL");
    u.searchParams.set("limit", "1000");
    u.searchParams.set("from_id", String(fromId));
    const res = await getJson(u.toString(), token);
    const body = asRecord(res.body);
    const results = Array.isArray(body?.results) ? body.results : [];
    if (res.status !== 200) {
      console.log(`billing ${key} HTTP ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      break;
    }
    for (const raw of results) {
      const row = asRecord(raw) ?? {};
      const info = asRecord(row.fulfillment_info) ?? {};
      const charge = asRecord(row.charge_info) ?? {};
      const inboundId = info.inbound_id != null ? String(info.inbound_id) : null;
      const inventoryId = typeof info.inventory_id === "string" ? info.inventory_id : null;
      if (!inboundId || !inventoryId) continue;
      out.push({
        inboundId,
        inventoryId,
        quantity: typeof info.quantity === "number" ? info.quantity : 0,
        date: typeof charge.creation_date_time === "string" ? charge.creation_date_time : null,
        itemId: typeof info.item_id === "string" ? info.item_id : null,
        type: typeof info.type === "string" ? info.type : null,
      });
    }
    const lastId = body?.last_id;
    if (results.length < 1000 || typeof lastId !== "number") break;
    fromId = lastId;
  }
  return out;
}

/**
 * Seller da sondagem, a organização dele e um token válido. Sem `mlUserId`,
 * pega a credencial mais recente: serve só num banco com uma loja. Em
 * produção, com várias lojas, passe o seller.
 */
export async function resolveProbeSeller(
  mlUserId?: number,
): Promise<{ sellerId: number; organizationId: string; token: string }> {
  const sellerId = mlUserId ?? (await latestCredentialSellerId());
  const link = await prisma.organizationMlSeller.findUnique({
    where: { mlUserId: sellerId },
    select: { organizationId: true },
  });
  if (!link) throw new Error(`Seller ${sellerId} sem organização.`);
  const token = await resolveSellerAccessToken(sellerId);
  if (!token) throw new Error("Sem access token.");
  return { sellerId, organizationId: link.organizationId, token };
}

async function latestCredentialSellerId(): Promise<number> {
  const cred = await prisma.mlSellerCredentials.findFirst({ orderBy: { updatedAt: "desc" } });
  if (!cred) throw new Error("Sem ml_seller_credentials.");
  return fromDbSellerId(cred.mlUserId);
}
