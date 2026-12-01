/**
 * Fase 0 do "Full baixa o galpão sozinho" (só leitura). Responde, na conta
 * real, qual operação do ML marca a chegada de um envio ao Full e quanto custa
 * ler. Também confere a hora de despacho das vendas que saem do galpão, usada
 * pelo inventário ("congelar cada produto ao contar").
 *
 * Responde:
 *  1. `operations/search` aceita só `seller_id`, sem `inventory_id`? Com e sem `type`.
 *  2. Para os envios ao Full do período (tela Envios Full + faturamento do Full):
 *     unidades por tipo de operação que cita o `inbound_id`, comparadas com as
 *     unidades enviadas, e a data da primeira e da última operação.
 *  3. Tipos de operação do período: contagem, soma de unidades e referências.
 *  4. Hora do despacho em `/shipments/{id}` e `/shipments/{id}/history` de
 *     vendas recentes que saíram do galpão. Só status e datas: o corpo do
 *     envio tem endereço do comprador e nunca é impresso nem gravado.
 *
 * Só faz GET no ML e SELECT no banco.
 *
 * Uso:
 *   npx tsx scripts/probe-full-inbound-signal.ts
 *   npx tsx scripts/probe-full-inbound-signal.ts --days=60 --max-inbounds=6 --shipments=10
 *   npx tsx scripts/probe-full-inbound-signal.ts --max-inventories=10   # menos chamadas ao ML
 *
 * A busca de operações exige `inventory_id` (conferido em 01/12/2026): cada
 * inventário dos envios é lido uma vez, um por vez, com o progresso impresso.
 *
 * Grava o resumo em tmp/probe-full-inbound-signal.json.
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/lib/db/db";
import { getMercadoLibreConfig } from "../src/lib/mercadolibre/config";
import { asRecord, fullBillingLines, getJson, resolveProbeSeller, type InboundLine, type Json } from "./probe-ml-shared";

const DAY_MS = 86_400_000;

function numberArg(name: string, fallback: number, max: number): number {
  const raw = process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
  const n = raw ? Number(raw) : fallback;
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : fallback;
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── Operações do Full ────────────────────────────────────────────────────

type OpsSearch = { status: number; ops: Json[]; pages: number; error: string | null };

async function searchOps(token: string, params: Record<string, string>, maxPages: number): Promise<OpsSearch> {
  const { apiBase } = getMercadoLibreConfig();
  const ops: Json[] = [];
  let scroll: string | null = null;
  let pages = 0;
  for (; pages < maxPages; pages += 1) {
    const u = new URL(`${apiBase}/stock/fulfillment/operations/search`);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    u.searchParams.set("limit", "1000");
    if (scroll) u.searchParams.set("scroll", scroll);
    const res = await getJson(u.toString(), token);
    if (res.status !== 200) {
      return { status: res.status, ops, pages, error: JSON.stringify(res.body).slice(0, 300) };
    }
    const body = asRecord(res.body);
    ops.push(...(Array.isArray(body?.results) ? body.results : []).map((r) => asRecord(r) ?? {}));
    const next = asRecord(body?.paging)?.scroll;
    scroll = typeof next === "string" && next ? next : null;
    if (!scroll) {
      pages += 1;
      break;
    }
    await sleep(800);
  }
  return { status: 200, ops, pages, error: null };
}

function opQuantity(op: Json): number {
  const q = Number(asRecord(op.detail)?.available_quantity ?? 0);
  return Number.isFinite(q) ? q : 0;
}

function opRefs(op: Json): Array<{ type: string; value: string }> {
  const refs = Array.isArray(op.external_references) ? op.external_references : [];
  return refs
    .map((r) => asRecord(r))
    .filter((r): r is Json => r != null)
    .map((r) => ({ type: String(r.type), value: String(r.value) }));
}

function inboundIdsOf(op: Json): string[] {
  return opRefs(op)
    .filter((r) => r.type === "inbound_id")
    .map((r) => r.value);
}

type TypeSummary = { count: number; units: number; refTypes: string[] };

function summarizeTypes(ops: Json[]): Record<string, TypeSummary> {
  const out: Record<string, { count: number; units: number; refTypes: Set<string> }> = {};
  for (const op of ops) {
    const t = String(op.type);
    const cur = out[t] ?? { count: 0, units: 0, refTypes: new Set<string>() };
    cur.count += 1;
    cur.units += opQuantity(op);
    for (const r of opRefs(op)) cur.refTypes.add(r.type);
    out[t] = cur;
  }
  return Object.fromEntries(
    Object.entries(out).map(([t, v]) => [t, { count: v.count, units: v.units, refTypes: [...v.refTypes] }]),
  );
}

// ─── Envios ao Full do período ────────────────────────────────────────────

type InboundSource = {
  inboundId: string;
  date: string | null;
  /** Unidades na tela Envios Full (`FullShipment.totalUnits`). */
  localUnits: number | null;
  /** Linhas do faturamento: unidades por inventário. */
  billed: InboundLine[];
};

async function loadInbounds(input: {
  organizationId: string;
  token: string;
  since: Date;
}): Promise<InboundSource[]> {
  const local = await prisma.fullShipment.findMany({
    where: { organizationId: input.organizationId, mlInboundId: { not: null }, shippedAt: { gte: input.since } },
    select: { mlInboundId: true, shippedAt: true, totalUnits: true },
    orderBy: { shippedAt: "desc" },
    take: 100,
  });
  const months = new Set<string>();
  for (let d = new Date(input.since); d <= new Date(); d = new Date(d.getTime() + 28 * DAY_MS)) {
    months.add(`${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`);
  }
  const now = new Date();
  months.add(`${now.getUTCFullYear()}-${now.getUTCMonth() + 1}`);
  const billed: InboundLine[] = [];
  for (const key of months) {
    const [year, month] = key.split("-").map(Number);
    const lines = await fullBillingLines(input.token, year, month);
    console.log(`  faturamento Full ${key}: ${lines.length} linhas com inbound_id`);
    billed.push(...lines);
    await sleep(1500);
  }
  const byId = new Map<string, InboundSource>();
  for (const s of local) {
    const id = s.mlInboundId as string;
    byId.set(id, { inboundId: id, date: s.shippedAt.toISOString(), localUnits: s.totalUnits, billed: [] });
  }
  for (const line of billed) {
    const cur = byId.get(line.inboundId) ?? { inboundId: line.inboundId, date: line.date, localUnits: null, billed: [] };
    cur.billed.push(line);
    if (!cur.date && line.date) cur.date = line.date;
    byId.set(line.inboundId, cur);
  }
  return [...byId.values()]
    .filter((ib) => ib.date == null || new Date(ib.date).getTime() >= input.since.getTime())
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

type InboundReport = {
  inboundId: string;
  date: string | null;
  localUnits: number | null;
  billedUnits: number;
  inventories: number;
  /** Operações que citam este envio, por tipo. */
  opsByType: Record<string, { count: number; units: number; first: string; last: string }>;
  /** Por inventário: faturado × soma das operações que citam o envio, por tipo. */
  byInventory: Array<{ inventoryId: string; billed: number; opsUnitsByType: Record<string, number> }>;
  source: "seller_search" | "per_inventory";
};

function reportInbound(ib: InboundSource, ops: Json[], source: InboundReport["source"]): InboundReport {
  const mine = ops.filter((op) => inboundIdsOf(op).includes(ib.inboundId));
  const opsByType: InboundReport["opsByType"] = {};
  for (const op of mine) {
    const t = String(op.type);
    const at = String(op.date_created);
    const cur = opsByType[t] ?? { count: 0, units: 0, first: at, last: at };
    cur.count += 1;
    cur.units += opQuantity(op);
    if (at < cur.first) cur.first = at;
    if (at > cur.last) cur.last = at;
    opsByType[t] = cur;
  }
  const inventories = [...new Set(ib.billed.map((l) => l.inventoryId))];
  return {
    inboundId: ib.inboundId,
    date: ib.date,
    localUnits: ib.localUnits,
    billedUnits: ib.billed.reduce((s, l) => s + l.quantity, 0),
    inventories: inventories.length,
    opsByType,
    byInventory: inventories.map((inventoryId) => {
      const opsUnitsByType: Record<string, number> = {};
      for (const op of mine.filter((o) => String(o.inventory_id) === inventoryId)) {
        opsUnitsByType[String(op.type)] = (opsUnitsByType[String(op.type)] ?? 0) + opQuantity(op);
      }
      return {
        inventoryId,
        billed: ib.billed.filter((l) => l.inventoryId === inventoryId).reduce((s, l) => s + l.quantity, 0),
        opsUnitsByType,
      };
    }),
    source,
  };
}

// ─── Hora do despacho das vendas que saem do galpão ───────────────────────

const DATE_KEY = /date|_at$/i;

/** Só chaves de data e status: o resto do envio (endereço do comprador) não sai daqui. */
function pickDates(value: unknown): Record<string, string | null> {
  const record = asRecord(value);
  if (!record) return {};
  const out: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(record)) {
    if (DATE_KEY.test(k) && (typeof v === "string" || v == null)) out[k] = (v as string | null) ?? null;
  }
  return out;
}

type ShipmentProbe = {
  shipmentId: string;
  saleAt: string;
  newFormat: { http: number; status: string | null; substatus: string | null; logistic: string | null; statusHistory: Record<string, string | null> };
  oldFormat: { http: number; statusHistory: Record<string, string | null> };
  history: { http: number; entries: Array<{ status: string | null; substatus: string | null; date: string | null }> };
};

async function probeShipment(token: string, shipmentId: string, saleAt: Date): Promise<ShipmentProbe> {
  const { apiBase } = getMercadoLibreConfig();
  const base = `${apiBase}/shipments/${encodeURIComponent(shipmentId)}`;
  const fresh = await getJson(base, token, { "x-format-new": "true" });
  const n = asRecord(fresh.body) ?? {};
  const logistic = asRecord(n.logistic);
  const old = await getJson(base, token);
  const o = asRecord(old.body) ?? {};
  const hist = await getJson(`${base}/history`, token);
  const histList = Array.isArray(hist.body) ? hist.body : Array.isArray(asRecord(hist.body)?.results) ? (asRecord(hist.body)?.results as unknown[]) : [];
  return {
    shipmentId,
    saleAt: saleAt.toISOString(),
    newFormat: {
      http: fresh.status,
      status: typeof n.status === "string" ? n.status : null,
      substatus: typeof n.substatus === "string" ? n.substatus : null,
      logistic: typeof logistic?.type === "string" ? logistic.type : typeof n.logistic_type === "string" ? n.logistic_type : null,
      statusHistory: pickDates(n.status_history),
    },
    oldFormat: { http: old.status, statusHistory: pickDates(o.status_history) },
    history: {
      http: hist.status,
      entries: histList.slice(0, 20).map((raw) => {
        const e = asRecord(raw) ?? {};
        return {
          status: typeof e.status === "string" ? e.status : null,
          substatus: typeof e.substatus === "string" ? e.substatus : null,
          date: typeof e.date === "string" ? e.date : null,
        };
      }),
    },
  };
}

// ─── Main ─────────────────────────────────────────────────────────────────

async function main() {
  const days = numberArg("days", 60, 60);
  const maxInbounds = numberArg("max-inbounds", 6, 30);
  const maxShipments = numberArg("shipments", 10, 30);
  const maxInventories = numberArg("inventories-per-inbound", 6, 40);
  const maxTotalInventories = numberArg("max-inventories", 20, 80);

  const { sellerId, organizationId, token } = await resolveProbeSeller();
  const now = new Date();
  const since = new Date(now.getTime() - days * DAY_MS);
  console.log(`seller ${sellerId} · janela ${ymd(since)}..${ymd(now)}`);

  // 1. Busca só por seller.
  console.log("\n1. operations/search só com seller_id");
  const weekAgo = ymd(new Date(now.getTime() - 7 * DAY_MS));
  const sellerNoType = await searchOps(token, { seller_id: String(sellerId), date_from: weekAgo, date_to: ymd(now) }, 3);
  const sellerInbound = await searchOps(
    token,
    { seller_id: String(sellerId), date_from: ymd(since), date_to: ymd(now), type: "INBOUND_RECEPTION" },
    5,
  );
  const sellerTransfer = await searchOps(
    token,
    { seller_id: String(sellerId), date_from: ymd(since), date_to: ymd(now), type: "TRANSFER_DELIVERY" },
    5,
  );
  const sellerSearch = {
    noType7d: { http: sellerNoType.status, results: sellerNoType.ops.length, inventories: new Set(sellerNoType.ops.map((o) => String(o.inventory_id))).size, error: sellerNoType.error },
    inboundReception: { http: sellerInbound.status, results: sellerInbound.ops.length, error: sellerInbound.error },
    transferDelivery: { http: sellerTransfer.status, results: sellerTransfer.ops.length, error: sellerTransfer.error },
    fieldsOfFirstOp: sellerNoType.ops[0] ? Object.keys(sellerNoType.ops[0]) : [],
  };
  console.log(JSON.stringify(sellerSearch, null, 2));
  const sellerWorks = sellerNoType.status === 200 && sellerNoType.ops.length > 0;

  // Operações do período inteiro (quando a busca por seller funciona, uma busca só).
  const periodOps: Json[] = [];
  if (sellerWorks) {
    const all = await searchOps(token, { seller_id: String(sellerId), date_from: ymd(since), date_to: ymd(now) }, 30);
    periodOps.push(...all.ops);
    console.log(`   período inteiro por seller: HTTP ${all.status}, ${all.ops.length} operações em ${all.pages} página(s)`);
  } else {
    console.log("   → a busca exige inventory_id: as operações serão lidas inventário por inventário.");
  }

  // 2. Envios ao Full.
  console.log("\n2. envios ao Full do período");
  const inbounds = (await loadInbounds({ organizationId, token, since })).slice(0, maxInbounds);
  console.log(`  ${inbounds.length} envio(s) para conferir: ${inbounds.map((ib) => ib.inboundId).join(", ") || "nenhum"}`);
  if (!sellerWorks) {
    // A API exige inventory_id: cada inventário é lido uma vez só, na janela
    // inteira, mesmo que apareça em mais de um envio.
    const inventories = [
      ...new Set(inbounds.flatMap((ib) => [...new Set(ib.billed.map((l) => l.inventoryId))].slice(0, maxInventories))),
    ].slice(0, maxTotalInventories);
    const opsFrom = ymd(new Date(now.getTime() - Math.min(days, 59) * DAY_MS));
    console.log(`  lendo as operações de ${inventories.length} inventário(s), um por vez (${opsFrom}..${ymd(now)})`);
    for (const [index, inventoryId] of inventories.entries()) {
      const r = await searchOps(
        token,
        { seller_id: String(sellerId), inventory_id: inventoryId, date_from: opsFrom, date_to: ymd(now) },
        10,
      );
      console.log(
        `   [${index + 1}/${inventories.length}] ${inventoryId}: HTTP ${r.status}, ${r.ops.length} operações${r.error ? ` · ${r.error.slice(0, 160)}` : ""}`,
      );
      periodOps.push(...r.ops.map((op) => ({ inventory_id: inventoryId, ...op })));
      await sleep(1500);
    }
  }
  const reports: InboundReport[] = [];
  for (const ib of inbounds) {
    const r = reportInbound(ib, periodOps, sellerWorks ? "seller_search" : "per_inventory");
    reports.push(r);
    console.log(
      `  envio ${r.inboundId} (${r.date ?? "sem data"}) · tela ${r.localUnits ?? "—"} un · faturado ${r.billedUnits} un em ${r.inventories} inventário(s)`,
    );
    for (const [t, v] of Object.entries(r.opsByType)) {
      console.log(`     ${t}: ${v.count} op, ${v.units} un, ${v.first} → ${v.last}`);
    }
    if (Object.keys(r.opsByType).length === 0) console.log("     nenhuma operação cita este envio");
    for (const inv of r.byInventory) {
      console.log(`     inv ${inv.inventoryId}: faturado ${inv.billed} · operações do envio ${JSON.stringify(inv.opsUnitsByType)}`);
    }
  }

  // 3. Tipos de operação do período.
  console.log("\n3. tipos de operação do período");
  const opTypes = summarizeTypes(periodOps);
  for (const [t, v] of Object.entries(opTypes).sort((a, b) => b[1].count - a[1].count)) {
    console.log(`  ${t}: ${v.count} op, ${v.units} un, refs ${JSON.stringify(v.refTypes)}`);
  }

  // 4. Hora do despacho.
  console.log("\n4. hora do despacho de vendas que saíram do galpão");
  const sales = await prisma.stockMovement.findMany({
    where: { organizationId, type: "sale", location: "own", shipmentId: { not: null } },
    orderBy: { occurredAt: "desc" },
    take: maxShipments,
    select: { shipmentId: true, occurredAt: true },
  });
  const shipments: ShipmentProbe[] = [];
  for (const sale of sales) {
    const probe = await probeShipment(token, sale.shipmentId as string, sale.occurredAt);
    shipments.push(probe);
    console.log(
      `  ${probe.shipmentId} venda ${probe.saleAt} · ${probe.newFormat.logistic ?? "?"} ${probe.newFormat.status ?? "?"}/${probe.newFormat.substatus ?? "-"}`,
    );
    console.log(`     status_history (novo): ${JSON.stringify(probe.newFormat.statusHistory)}`);
    console.log(`     status_history (antigo): ${JSON.stringify(probe.oldFormat.statusHistory)}`);
    console.log(`     /history HTTP ${probe.history.http}: ${JSON.stringify(probe.history.entries.slice(0, 8))}`);
    await sleep(500);
  }

  const outDir = join(process.cwd(), "tmp");
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "probe-full-inbound-signal.json");
  writeFileSync(
    outPath,
    JSON.stringify({ generatedAt: now.toISOString(), days, sellerSearch, inbounds: reports, opTypes, shipments }, null, 2),
  );
  console.log(`\nResumo gravado em ${outPath}`);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
