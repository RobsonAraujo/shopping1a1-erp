/**
 * Fase 0 do painel Flex (só leitura). Responde, na conta real:
 *  1. De onde vem o valor que o ML paga por envio Flex: `lead_time.cost`,
 *     `/costs` (`receiver.cost`, `senders[].cost`, `senders[].compensation`)
 *     ou `payments[].shipping_cost` do pedido. Compara com as colunas de envio
 *     da planilha Por Vendas, se o mês estiver importado no DRE.
 *  2. Como achar a zona do envio: campo do envio, ponto no polígono das zonas
 *     do Flex (`/flex/.../coverage/zones/v1`) ou bairro.
 *  3. Se `/flex/sites/MLB/shipments/{id}/assignment/v2` devolve o motorista
 *     depois da entrega, e o nickname dele em `/users/{id}`.
 *  4. Datas de coleta e entrega (`status_history`, formato antigo) e peso.
 *  5. Se os códigos da fatura da transportadora são envios Flex da loja, e
 *     como o valor cobrado se distribui por zona, cidade e peso.
 *
 * Dado de comprador NUNCA é impresso nem gravado: do destino saem só cidade,
 * bairro, UF e os 5 primeiros dígitos do CEP. Latitude e longitude são usadas
 * só em memória, para achar a zona. Do corpo dos envios também saem os nomes
 * dos campos (sem valores), para achar campos que a documentação não cita.
 *
 * Só faz GET no ML e SELECT no banco. Exceção: com o token do seller vencido,
 * `resolveSellerAccessToken` renova e grava o token novo (precisa das três
 * variáveis OAuth do ML). Para ficar só na leitura em produção, abra a Maipo
 * logado na loja antes: o app renova o token e o script só o lê.
 *
 * `--seller=<ml_user_id>` é obrigatório: num banco com várias lojas o script
 * não escolhe sozinho.
 *
 * Uso:
 *   npx tsx scripts/probe-flex-shipments.ts --seller=123
 *   npx tsx scripts/probe-flex-shipments.ts --seller=123 --invoice=tmp/flex/vitom-2026-11-q2.csv --invoice-limit=40 --recent=20 --days=15
 *   DOTENV_CONFIG_PATH=.env.production.local npx tsx scripts/probe-flex-shipments.ts --seller=123
 *
 * A fatura é um CSV sem dado de comprador: `code,collected_on,charged,multiplier`.
 * Grava o resumo em tmp/probe-flex-shipments.json.
 */
import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/lib/db/db";
import { fetchPaidOrdersByPeriod } from "../src/lib/mercadolibre/api";
import { getMercadoLibreConfig } from "../src/lib/mercadolibre/config";
import { mapWithConcurrency } from "../src/lib/mercadolibre/concurrency";
import { shipmentIdsToClassify } from "../src/lib/lucratividade/sales/flex-shipments";
import { zonedYmd } from "../src/lib/report-timezone";
import { asRecord, getJson, resolveProbeSeller, type Json } from "./probe-ml-shared";

const DAY_MS = 86_400_000;
const CONCURRENCY = 4;

function arg(name: string): string | undefined {
  return process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
}

function numberArg(name: string, fallback: number, max: number): number {
  const n = Number(arg(name));
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : fallback;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function list(value: unknown): Json[] {
  return Array.isArray(value) ? value.map((v) => asRecord(v) ?? {}) : [];
}

// ─── Fatura da transportadora (CSV sem dado de comprador) ─────────────────

type InvoiceLine = { code: string; collectedOn: string; charged: number; multiplier: number };

function readInvoice(path: string): InvoiceLine[] {
  const [, ...rows] = readFileSync(path, "utf8").trim().split(/\r?\n/);
  return rows
    .map((row) => row.split(","))
    .filter((cols) => /^\d{8,}$/.test(cols[0] ?? ""))
    .map(([code, collectedOn, charged, multiplier]) => ({
      code,
      collectedOn,
      charged: Number(charged),
      multiplier: Number(multiplier) || 1,
    }));
}

// ─── Zonas do Flex ────────────────────────────────────────────────────────

type Ring = Array<[number, number]>;
type ZoneShape = { id: string; label: string | null; scope: string | null; polygons: Ring[][] };

function toPolygons(geometry: Json | null): Ring[][] {
  if (!geometry) return [];
  const coords = geometry.coordinates;
  const ring = (r: unknown): Ring =>
    (Array.isArray(r) ? r : []).filter(
      (p): p is [number, number] => Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number",
    );
  if (geometry.type === "Polygon" && Array.isArray(coords)) return [coords.map(ring)];
  if (geometry.type === "MultiPolygon" && Array.isArray(coords)) {
    return coords.map((poly) => (Array.isArray(poly) ? poly.map(ring) : []));
  }
  return [];
}

/** Ray casting; coordenadas GeoJSON são [lng, lat]. Buracos (anéis internos) excluem. */
function insideRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function zonesContaining(zones: ZoneShape[], lat: number, lng: number): string[] {
  return zones
    .filter((zone) =>
      zone.polygons.some(
        ([outer, ...holes]) => !!outer && insideRing(lng, lat, outer) && !holes.some((h) => insideRing(lng, lat, h)),
      ),
    )
    .map((zone) => zone.id);
}

async function loadFlexSetup(token: string, sellerId: number) {
  const { apiBase } = getMercadoLibreConfig();
  const subs = await getJson(`${apiBase}/flex/sites/MLB/users/${sellerId}/subscriptions/v1`, token);
  const subscriptions = list(subs.body).map((s) => ({
    serviceId: s.service_id,
    mode: s.mode,
    status: s.status,
    originCity: str(asRecord(asRecord(s.origin)?.city)?.name),
    configuration: s.configuration ?? null,
  }));
  const flex = subscriptions.find((s) => s.mode === "FLEX") ?? subscriptions[0];
  const shapes: ZoneShape[] = [];
  let zonesReport: Json = { http: null, note: "sem assinatura Flex" };
  if (flex?.serviceId != null) {
    const res = await getJson(
      `${apiBase}/flex/sites/MLB/users/${sellerId}/services/${flex.serviceId}/configurations/coverage/zones/v1?show_availables=true`,
      token,
    );
    const body = asRecord(res.body) ?? {};
    const selected = list(body.zones).map((z) => ({ id: z.id, cutoff: z.cutoff ?? null }));
    const availables = list(asRecord(body.availables)?.zones);
    for (const z of availables) {
      const feature = asRecord(z.polygon);
      shapes.push({
        id: String(z.id),
        label: str(z.label),
        scope: str(z.scope),
        polygons: toPolygons(asRecord(feature?.geometry)),
      });
    }
    zonesReport = {
      http: res.status,
      error: res.status === 200 ? null : JSON.stringify(res.body).slice(0, 300),
      selected,
      availables: availables.map((z, i) => ({
        id: z.id,
        label: z.label,
        scope: z.scope,
        selected: selected.some((s) => s.id === z.id),
        neighborhoods: Array.isArray(z.neighborhoods) ? z.neighborhoods.length : null,
        neighborhoodsSample: (Array.isArray(z.neighborhoods) ? z.neighborhoods : []).slice(0, 5),
        polygonRings: shapes[i]?.polygons.reduce((n, p) => n + p.length, 0) ?? 0,
        polygonPoints: shapes[i]?.polygons.flat().reduce((n, r) => n + r.length, 0) ?? 0,
        price: z.price ?? null,
        pricing: z.pricing ?? null,
        allowExtended: z.allow_extended ?? null,
      })),
      cutoffs: asRecord(body.availables)?.cutoffs ?? null,
    };
  }
  return { subscriptionsHttp: subs.status, subscriptions, zonesReport, shapes };
}

// ─── Um envio ─────────────────────────────────────────────────────────────

function pickDates(history: unknown): Json {
  const h = asRecord(history) ?? {};
  const out: Json = {};
  for (const [k, v] of Object.entries(h)) if (k.startsWith("date_")) out[k] = v;
  return out;
}

function sanitizeCosts(body: unknown, sellerId: number): Json {
  const b = asRecord(body) ?? {};
  const party = (p: Json) => ({ cost: p.cost ?? null, compensation: p.compensation ?? null, save: p.save ?? null, discounts: p.discounts ?? [] });
  return {
    gross_amount: b.gross_amount ?? null,
    receiver: party(asRecord(b.receiver) ?? {}),
    senders: list(b.senders).map((s) => ({ isSeller: num(s.user_id) === sellerId, ...party(s) })),
  };
}

type ShipmentProbe = {
  shipmentId: string;
  sources: string[];
  newFormat: Json;
  oldFormat: Json;
  costs: Json;
  items: Json;
  assignment: Json;
  order: Json | null;
  zone: { byPolygon: string[]; hasLatLng: boolean };
};

async function probeShipment(token: string, sellerId: number, id: string, shapes: ZoneShape[], sources: string[]): Promise<ShipmentProbe> {
  const { apiBase } = getMercadoLibreConfig();
  const base = `${apiBase}/shipments/${id}`;
  const [n, o, c, it, as] = await Promise.all([
    getJson(base, token, { "x-format-new": "true" }),
    getJson(base, token),
    getJson(`${base}/costs`, token, { "x-format-new": "true" }),
    getJson(`${base}/items`, token, { "x-format-new": "true" }),
    getJson(`${apiBase}/flex/sites/MLB/shipments/${id}/assignment/v2`, token),
  ]);
  const nb = asRecord(n.body) ?? {};
  const ob = asRecord(o.body) ?? {};
  const address = asRecord(asRecord(nb.destination)?.shipping_address) ?? {};
  const lat = num(address.latitude);
  const lng = num(address.longitude);
  const leadTime = asRecord(nb.lead_time) ?? {};
  const items = list(it.body);
  const orderId = items.map((i) => i.order_id).find((v) => v != null) ?? ob.order_id ?? null;

  let order: Json | null = null;
  if (orderId != null) {
    const r = await getJson(`${apiBase}/orders/${orderId}`, token);
    const b = asRecord(r.body) ?? {};
    order = {
      http: r.status,
      orderId: String(orderId),
      status: b.status ?? null,
      dateClosed: b.date_closed ?? null,
      totalAmount: b.total_amount ?? null,
      paidAmount: b.paid_amount ?? null,
      tags: b.tags ?? [],
      items: list(b.order_items).map((l) => ({
        itemId: asRecord(l.item)?.id ?? null,
        quantity: l.quantity ?? null,
        unitPrice: l.unit_price ?? null,
        saleFee: l.sale_fee ?? null,
        listingTypeId: l.listing_type_id ?? null,
      })),
      payments: list(b.payments).map((p) => ({
        status: p.status ?? null,
        transactionAmount: p.transaction_amount ?? null,
        shippingCost: p.shipping_cost ?? null,
        totalPaidAmount: p.total_paid_amount ?? null,
      })),
    };
  }

  const shippingOption = asRecord(ob.shipping_option) ?? {};
  return {
    shipmentId: id,
    sources,
    newFormat: {
      http: n.status,
      keys: Object.keys(nb).sort(),
      status: nb.status ?? null,
      substatus: nb.substatus ?? null,
      logistic: nb.logistic ?? null,
      dateCreated: nb.date_created ?? null,
      tags: nb.tags ?? [],
      declaredValue: nb.declared_value ?? null,
      dimensions: nb.dimensions ?? null,
      leadTimeKeys: Object.keys(leadTime).sort(),
      leadTime: {
        cost: leadTime.cost ?? null,
        list_cost: leadTime.list_cost ?? null,
        cost_type: leadTime.cost_type ?? null,
        shipping_method: leadTime.shipping_method ?? null,
        delivery_type: leadTime.delivery_type ?? null,
        service_id: leadTime.service_id ?? null,
      },
      destination: {
        addressKeys: Object.keys(address).sort(),
        city: str(asRecord(address.city)?.name),
        municipality: str(asRecord(address.municipality)?.name),
        neighborhood: str(asRecord(address.neighborhood)?.name),
        state: str(asRecord(address.state)?.id),
        zipPrefix: str(address.zip_code)?.replace(/\D/g, "").slice(0, 5) ?? null,
        types: address.types ?? null,
        deliveryPreference: address.delivery_preference ?? null,
        geolocationType: address.geolocation_type ?? null,
      },
    },
    oldFormat: {
      http: o.status,
      keys: Object.keys(ob).sort(),
      statusHistory: pickDates(ob.status_history),
      baseCost: ob.base_cost ?? null,
      orderCost: ob.order_cost ?? null,
      costComponents: ob.cost_components ?? null,
      shippingOption: {
        cost: shippingOption.cost ?? null,
        list_cost: shippingOption.list_cost ?? null,
        name: shippingOption.name ?? null,
        shipping_method_id: shippingOption.shipping_method_id ?? null,
        delivery_type: shippingOption.delivery_type ?? null,
      },
      shippingItems: list(ob.shipping_items).map((s) => ({ id: s.id ?? null, quantity: s.quantity ?? null, dimensions: s.dimensions ?? null })),
    },
    costs: { http: c.status, ...sanitizeCosts(c.body, sellerId) },
    items: {
      http: it.status,
      lines: items.map((i) => ({ itemId: i.item_id ?? null, quantity: i.quantity ?? i.requested_quantity ?? null, orderId: i.order_id ?? null, dimensions: i.dimensions ?? null })),
    },
    assignment: { http: as.status, driverId: asRecord(as.body)?.driver_id ?? null, error: as.status === 200 ? null : JSON.stringify(as.body).slice(0, 200) },
    order,
    zone: { byPolygon: lat !== null && lng !== null ? zonesContaining(shapes, lat, lng) : [], hasLatLng: lat !== null && lng !== null },
  };
}

// ─── Planilha Por Vendas (DRE) ────────────────────────────────────────────

async function sheetShippingColumns(organizationId: string, shipmentIds: Set<string>) {
  const imports = await prisma.dreReconciliationImport.findMany({
    where: { organizationId, year: 2026, month: { in: [11, 12] }, status: { in: ["confirmed", "pending"] } },
    orderBy: { uploadedAt: "desc" },
    select: { id: true, year: true, month: true, status: true },
  });
  const byShipment: Record<string, Json[]> = {};
  const shippingHeaders = new Set<string>();
  for (const imp of imports) {
    const entries = await prisma.dreReconciliationEntry.findMany({
      where: { organizationId, importId: imp.id },
      select: { rawJson: true, operationType: true },
    });
    for (const entry of entries) {
      const raw = asRecord(entry.rawJson) ?? {};
      for (const key of Object.keys(raw)) {
        if (/envio|frete|bonus|bonific|flex/.test(key)) shippingHeaders.add(key);
      }
      const shipment = raw["numero do envio"];
      const key = shipment == null ? null : String(shipment).replace(/\.0$/, "");
      if (!key || !shipmentIds.has(key)) continue;
      const picked: Json = { import: `${imp.year}-${imp.month} ${imp.status}`, operationType: entry.operationType };
      for (const [k, v] of Object.entries(raw)) {
        if (/envio|frete|bonus|bonific|flex|tarifa/.test(k) && !/endereco|cep|destinat/.test(k)) picked[k] = v;
      }
      (byShipment[key] ??= []).push(picked);
    }
  }
  return { imports: imports.map((i) => `${i.year}-${i.month} ${i.status}`), shippingHeaders: [...shippingHeaders].sort(), byShipment };
}

// ─── Resumos ──────────────────────────────────────────────────────────────

function stats(values: Array<number | null>) {
  const known = values.filter((v): v is number => v !== null);
  const nonZero = known.filter((v) => v !== 0);
  const distinct = new Map<number, number>();
  for (const v of known) distinct.set(v, (distinct.get(v) ?? 0) + 1);
  return {
    known: known.length,
    nonZero: nonZero.length,
    min: known.length ? Math.min(...known) : null,
    max: known.length ? Math.max(...known) : null,
    topValues: [...distinct.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
  };
}

function weightBand(grams: number | null): string {
  if (grams === null) return "sem peso";
  if (grams <= 500) return "até 0,5 kg";
  if (grams <= 5000) return "0,5–5 kg";
  return "acima de 5 kg";
}

function shipmentWeightGrams(p: ShipmentProbe): number | null {
  const dims = asRecord(p.newFormat.dimensions);
  const w = num(dims?.weight);
  if (w !== null) return w;
  const legacy = (p.oldFormat.shippingItems as Json[])[0]?.dimensions;
  const m = typeof legacy === "string" ? legacy.match(/,(\d+)/) : null;
  return m ? Number(m[1]) : null;
}

function countBy<T>(rows: T[], key: (row: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    const k = key(row);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

// ─── Main ─────────────────────────────────────────────────────────────────

async function main() {
  const days = numberArg("days", 15, 60);
  const recentWanted = numberArg("recent", 40, 200);
  const invoicePath = arg("invoice") ?? join("tmp", "flex", "vitom-2026-11-q2.csv");
  const invoiceLimit = numberArg("invoice-limit", 500, 500);

  const sellerArg = Number(arg("seller"));
  if (!Number.isSafeInteger(sellerArg) || sellerArg <= 0) {
    console.error(
      "Passe --seller=<ml_user_id> (o ID de vendedor da loja no ML). Com várias lojas no banco, o script não escolhe sozinho.",
    );
    process.exit(1);
  }
  const { sellerId, organizationId, token } = await resolveProbeSeller(sellerArg);
  const now = new Date();
  console.log(`seller ${sellerId}`);

  console.log("\n1. assinatura e zonas do Flex");
  const setup = await loadFlexSetup(token, sellerId);
  console.log(`   assinaturas HTTP ${setup.subscriptionsHttp}: ${JSON.stringify(setup.subscriptions.map((s) => ({ mode: s.mode, status: s.status, serviceId: s.serviceId })))}`);
  console.log(`   zonas: ${setup.shapes.length} disponíveis, ${setup.shapes.filter((z) => z.polygons.length > 0).length} com polígono`);

  const invoice = existsSync(invoicePath) ? readInvoice(invoicePath).slice(0, invoiceLimit) : [];
  console.log(`\n2. fatura: ${invoice.length} linha(s) de ${invoicePath}`);

  console.log(`\n3. envios Flex dos últimos ${days} dias`);
  const orders = await fetchPaidOrdersByPeriod(token, sellerId, new Date(now.getTime() - days * DAY_MS), now);
  const candidates = shipmentIdsToClassify(orders);
  console.log(`   ${orders.length} pedidos pagos, ${candidates.length} envios de estoque próprio para classificar`);
  const { apiBase } = getMercadoLibreConfig();
  const recent: string[] = [];
  for (const id of candidates) {
    if (recent.length >= recentWanted) break;
    const r = await getJson(`${apiBase}/shipments/${id}`, token, { "x-format-new": "true" });
    const type = asRecord(asRecord(r.body)?.logistic)?.type;
    if (type === "self_service") recent.push(id);
  }
  console.log(`   ${recent.length} envio(s) Flex recentes`);

  const sourcesById = new Map<string, string[]>();
  for (const line of invoice) sourcesById.set(line.code, ["invoice"]);
  for (const id of recent) sourcesById.set(id, [...(sourcesById.get(id) ?? []), "recent"]);
  const ids = [...sourcesById.keys()];

  console.log(`\n4. lendo ${ids.length} envio(s) (envio, formato antigo, custos, itens, motorista, pedido)`);
  let done = 0;
  const probes = await mapWithConcurrency(ids, CONCURRENCY, async (id) => {
    const p = await probeShipment(token, sellerId, id, setup.shapes, sourcesById.get(id) ?? []);
    done += 1;
    if (done % 10 === 0 || done === ids.length) console.log(`   ${done}/${ids.length}`);
    return p;
  });

  console.log("\n5. motoristas");
  const driverCounts = new Map<string, { total: number; invoice: number; recent: number }>();
  for (const p of probes) {
    const d = p.assignment.driverId;
    const key = d == null ? `sem motorista (HTTP ${p.assignment.http})` : String(d);
    const c = driverCounts.get(key) ?? { total: 0, invoice: 0, recent: 0 };
    c.total += 1;
    if (p.sources.includes("invoice")) c.invoice += 1;
    if (p.sources.includes("recent")) c.recent += 1;
    driverCounts.set(key, c);
  }
  const drivers: Json[] = [];
  for (const [driverId, counts] of driverCounts) {
    let nickname: unknown = null;
    if (/^\d+$/.test(driverId)) {
      const u = await getJson(`${apiBase}/users/${driverId}`, token);
      nickname = asRecord(u.body)?.nickname ?? `HTTP ${u.status}`;
    }
    drivers.push({ driverId, nickname, ...counts });
    console.log(`   ${driverId} ${nickname ?? ""}: ${counts.total} envio(s) (fatura ${counts.invoice}, recentes ${counts.recent})`);
  }

  console.log("\n6. planilha Por Vendas (DRE) no banco");
  const sheet = await sheetShippingColumns(organizationId, new Set(ids));
  console.log(`   importações: ${sheet.imports.join(", ") || "nenhuma"} · envios achados: ${Object.keys(sheet.byShipment).length}`);
  console.log(`   colunas de envio: ${sheet.shippingHeaders.join(" | ")}`);

  // Candidatos ao "quanto o ML pagou pela entrega".
  const first = (p: ShipmentProbe) => ((p.costs.senders as Json[])[0] ?? {}) as Json;
  const receiver = (p: ShipmentProbe) => (p.costs.receiver ?? {}) as Json;
  const leadTime = (p: ShipmentProbe) => (p.newFormat.leadTime ?? {}) as Json;
  const paymentsShipping = (p: ShipmentProbe) =>
    p.order ? (p.order.payments as Json[]).reduce((s, pay) => s + (num(pay.shippingCost) ?? 0), 0) : null;
  const amountCandidates = {
    "lead_time.cost": stats(probes.map((p) => num(leadTime(p).cost))),
    "lead_time.list_cost": stats(probes.map((p) => num(leadTime(p).list_cost))),
    "costs.gross_amount": stats(probes.map((p) => num(p.costs.gross_amount))),
    "costs.receiver.cost": stats(probes.map((p) => num(receiver(p).cost))),
    "costs.receiver.compensation": stats(probes.map((p) => num(receiver(p).compensation))),
    "costs.senders[0].cost": stats(probes.map((p) => num(first(p).cost))),
    "costs.senders[0].compensation": stats(probes.map((p) => num(first(p).compensation))),
    "old.base_cost": stats(probes.map((p) => num(p.oldFormat.baseCost))),
    "old.shipping_option.cost": stats(probes.map((p) => num(asRecord(p.oldFormat.shippingOption)?.cost))),
    "old.shipping_option.list_cost": stats(probes.map((p) => num(asRecord(p.oldFormat.shippingOption)?.list_cost))),
    "order.payments[].shipping_cost": stats(probes.map(paymentsShipping)),
  };
  console.log("\n7. candidatos ao valor que o ML paga por envio");
  for (const [k, v] of Object.entries(amountCandidates)) console.log(`   ${k}: ${JSON.stringify(v)}`);

  // Fatura × zona, cidade, peso e data.
  const byCode = new Map(probes.map((p) => [p.shipmentId, p]));
  const invoiceRows = invoice.map((line) => {
    const p = byCode.get(line.code);
    const shipped = str(asRecord(p?.oldFormat.statusHistory)?.date_shipped);
    const delivered = str(asRecord(p?.oldFormat.statusHistory)?.date_delivered);
    return {
      line,
      found: !!p && p.newFormat.http === 200,
      logistic: str(asRecord(p?.newFormat.logistic)?.type),
      status: str(p?.newFormat.status),
      zone: p?.zone.byPolygon.join("+") || (p?.zone.hasLatLng ? "fora das zonas" : "sem coordenada"),
      city: str(asRecord(p?.newFormat.destination)?.city) ?? "sem cidade",
      weight: weightBand(p ? shipmentWeightGrams(p) : null),
      shippedYmd: shipped ? zonedYmd(new Date(shipped)) : null,
      deliveredYmd: delivered ? zonedYmd(new Date(delivered)) : null,
    };
  });
  const charged = [...new Set(invoice.map((l) => l.charged))].sort();
  const invoiceSummary = {
    lines: invoice.length,
    found: invoiceRows.filter((r) => r.found).length,
    selfService: invoiceRows.filter((r) => r.logistic === "self_service").length,
    status: countBy(invoiceRows, (r) => r.status ?? "?"),
    collectedVsShipped: countBy(invoiceRows, (r) =>
      r.shippedYmd === null ? "sem date_shipped" : r.shippedYmd === r.line.collectedOn ? "mesmo dia" : "dia diferente",
    ),
    collectedVsDelivered: countBy(invoiceRows, (r) =>
      r.deliveredYmd === null ? "sem date_delivered" : r.deliveredYmd === r.line.collectedOn ? "mesmo dia" : "dia diferente",
    ),
    chargedByZone: Object.fromEntries(charged.map((v) => [v, countBy(invoiceRows.filter((r) => r.line.charged === v), (r) => r.zone)])),
    chargedByWeight: Object.fromEntries(charged.map((v) => [v, countBy(invoiceRows.filter((r) => r.line.charged === v), (r) => r.weight)])),
    chargedByCity: Object.fromEntries(charged.map((v) => [v, countBy(invoiceRows.filter((r) => r.line.charged === v), (r) => r.city)])),
  };
  console.log("\n8. fatura × envio");
  console.log(JSON.stringify(invoiceSummary, null, 2));

  const outDir = join(process.cwd(), "tmp");
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "probe-flex-shipments.json");
  writeFileSync(
    outPath,
    JSON.stringify(
      {
        generatedAt: now.toISOString(),
        sellerId,
        flex: { subscriptionsHttp: setup.subscriptionsHttp, subscriptions: setup.subscriptions, zones: setup.zonesReport },
        drivers,
        amountCandidates,
        invoiceSummary,
        sheet,
        shipments: probes,
      },
      null,
      2,
    ),
  );
  console.log(`\nResumo gravado em ${outPath}`);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
