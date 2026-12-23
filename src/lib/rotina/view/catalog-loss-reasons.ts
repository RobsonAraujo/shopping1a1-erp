import type { CatalogBoost, CatalogBoosts } from "@/lib/catalog-report/status/catalog-boosts";
import { interleaveListPtBr } from "@/lib/format-list";
import { formatMoneyBRL } from "@/lib/format-money";
import { listingTypeName } from "@/lib/products/listing-groups/listing-option-label";

/**
 * "Por que você perde" no card de catálogo das Ações do dia, a partir da
 * mesma leitura do `price_to_win` v2: quem ganha, a que preço, e as vantagens
 * dele que o anúncio não tem. Puro: só monta frases. Cada frase vem em
 * partes, e o nome de cada vantagem é uma parte `tag` (vira tag na tela).
 *
 * - **Vantagem que falta**: o vencedor tem (`boosted`) e o anúncio não tem
 *   (`opportunity`). É a comparação direta, sem palpite.
 * - **"O ML também aponta"**: o anúncio não tem, e o vencedor não informa
 *   essa vantagem (prazo de entrega, custo do frete). Vantagem que os dois não
 *   têm (ex.: coleta para quem é Full) não entra: não explica a perda.
 * - **Premium sem parcelamento**: o ML não conta o parcelamento sem juros de um
 *   Premium (paga a tarifa maior e compete como um Clássico).
 */

export type CatalogLossInput = {
  rule: "catalog_losing" | "catalog_shared";
  mlItemId: string;
  /** Clássico/Premium deste anúncio. */
  listingTypeId: string | null;
  sellerPrice: number | null;
  winnerItemId: string | null;
  winnerPrice: number | null;
  boosts: CatalogBoosts | null;
  /** O vencedor é outro anúncio da própria loja (ex.: a outra opção de venda). */
  ownWinner: { mlItemId: string; listingTypeId: string | null } | null;
};

/** Parte de uma frase: texto corrido, ou o nome de uma vantagem (`tag`). */
export type CatalogReasonPart = { kind: "text" | "tag"; text: string };
/** Uma frase do card, em partes. */
export type CatalogReasonLine = CatalogReasonPart[];

const BOOST_LABEL: Record<string, string> = {
  fulfillment: "Full",
  free_installments: "Parcelamento sem juros",
  free_shipping: "Frete grátis",
  shipping_collect: "Coleta",
  same_day_shipping: "Envio no mesmo dia",
  lead_time: "Prazo de entrega",
  shipping_cost: "Custo do frete",
};

function text(value: string): CatalogReasonPart {
  return { kind: "text", text: value };
}

function tag(value: string): CatalogReasonPart {
  return { kind: "tag", text: value };
}

/** As vantagens como tags, com "," e "e" entre elas. */
function tagList(labels: readonly string[]): CatalogReasonPart[] {
  return interleaveListPtBr(labels.map(tag), text);
}

const PREMIUM_WITHOUT_INSTALLMENTS: CatalogReasonLine = [
  text("O ML não está contando "),
  tag(BOOST_LABEL.free_installments),
  text(" neste Premium."),
];

function boostLabel(boost: CatalogBoost): string {
  return BOOST_LABEL[boost.id] ?? boost.description ?? boost.id;
}

/** "Clássico"/"Premium", ou `null` para um tipo sem nome conhecido. */
function knownTypeName(listingTypeId: string | null): string | null {
  if (!listingTypeId) return null;
  const name = listingTypeName(listingTypeId);
  return name === listingTypeId ? null : name;
}

function subjectOf(rule: CatalogLossInput["rule"]): string {
  return rule === "catalog_losing" ? "Quem ganha" : "Quem divide o 1º lugar com você";
}

function ownWinnerLine(
  input: CatalogLossInput,
  winner: NonNullable<CatalogLossInput["ownWinner"]>,
): CatalogReasonLine {
  const type = knownTypeName(winner.listingTypeId);
  const who = type ? `o seu ${type}` : "outro anúncio seu";
  return [text(`${subjectOf(input.rule)} é ${who} (${winner.mlItemId}).`)];
}

/** Vantagens que o vencedor tem e o anúncio não tem. */
function missingBoosts(boosts: CatalogBoosts): CatalogBoost[] {
  if (!boosts.winner) return [];
  const own = new Map(boosts.own.map((boost) => [boost.id, boost.status]));
  return boosts.winner.filter(
    (boost) => boost.status === "boosted" && own.get(boost.id) === "opportunity",
  );
}

function outsideWinnerLine(input: CatalogLossInput): CatalogReasonLine | null {
  const subject = subjectOf(input.rule);
  const price = input.winnerPrice !== null ? ` vende a ${formatMoneyBRL(input.winnerPrice)}` : "";
  const winnerBoosts = input.boosts?.winner ?? null;
  if (!input.boosts || winnerBoosts === null) {
    return price ? [text(`${subject}${price}.`)] : null;
  }

  const missing = missingBoosts(input.boosts);
  if (missing.length > 0) {
    return [
      text(`${subject}${price} e tem `),
      ...tagList(missing.map(boostLabel)),
      text(", que você não tem."),
    ];
  }
  if (!price) return [text(`${subject} não tem vantagem a mais que você.`)];
  const higherPrice =
    input.rule === "catalog_losing" &&
    input.sellerPrice !== null &&
    input.winnerPrice !== null &&
    input.sellerPrice > input.winnerPrice + 0.005;
  return [
    text(
      higherPrice
        ? `${subject}${price}, sem vantagem a mais que você: a diferença é o preço.`
        : `${subject}${price}, sem vantagem a mais que você.`,
    ),
  ];
}

/**
 * O que o anúncio não tem e o vencedor não informa (ex.: prazo de entrega).
 * `skip`: o que outra frase já diz (o parcelamento do aviso do Premium).
 */
function alsoMissingLine(
  boosts: CatalogBoosts,
  skip: ReadonlySet<string>,
): CatalogReasonLine | null {
  if (!boosts.winner) return null;
  const reported = new Set(boosts.winner.map((boost) => boost.id));
  const labels = boosts.own
    .filter(
      (boost) =>
        boost.status === "opportunity" && !reported.has(boost.id) && !skip.has(boost.id),
    )
    .map(boostLabel);
  return labels.length > 0
    ? [text("O ML também aponta como vantagem que você não tem: "), ...tagList(labels), text(".")]
    : null;
}

function premiumWithoutInstallments(input: CatalogLossInput): boolean {
  return (
    input.listingTypeId === "gold_pro" &&
    (input.boosts?.own.some(
      (boost) => boost.id === "free_installments" && boost.status === "opportunity",
    ) ??
      false)
  );
}

/** As frases, na ordem do card. Vazio quando não há o que explicar. */
export function catalogLossReasons(input: CatalogLossInput): CatalogReasonLine[] {
  const lines: CatalogReasonLine[] = [];
  const selfWins = input.winnerItemId !== null && input.winnerItemId === input.mlItemId;
  const premiumNote = premiumWithoutInstallments(input);

  if (input.ownWinner && input.ownWinner.mlItemId !== input.mlItemId) {
    lines.push(ownWinnerLine(input, input.ownWinner));
  } else if (input.winnerItemId !== null && !selfWins) {
    const winnerLine = outsideWinnerLine(input);
    if (winnerLine) lines.push(winnerLine);
    const skip = new Set(premiumNote ? ["free_installments"] : []);
    const also = input.boosts ? alsoMissingLine(input.boosts, skip) : null;
    if (also) lines.push(also);
  }

  if (premiumNote) lines.push(PREMIUM_WITHOUT_INSTALLMENTS);
  return lines;
}
