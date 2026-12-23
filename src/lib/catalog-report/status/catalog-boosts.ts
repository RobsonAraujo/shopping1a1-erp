import { z } from "zod";

/**
 * Vantagens (`boosts`) da disputa de catálogo, lidas do `price_to_win` v2: as
 * do anúncio (`boosts`) e as do vencedor (`winner.boosts`), na mesma resposta.
 * É o que explica "por que você perde" nas Ações do dia. Puro e client-safe.
 *
 * Estados (documentação oficial do ML):
 * - `boosted`: tem a condição e ela conta a favor;
 * - `not_boosted`: tem a condição, mas ela não aumenta a chance;
 * - `opportunity`: não tem a condição; ter melhoraria a chance;
 * - `not_apply`: a condição não vale neste produto.
 */

export const CATALOG_BOOST_STATUSES = ["boosted", "not_boosted", "opportunity", "not_apply"] as const;

const boostSchema = z.object({
  id: z.string().trim().min(1).max(60),
  status: z.enum(CATALOG_BOOST_STATUSES),
  /** Texto do ML ("Envios no mesmo dia"): rótulo de reserva para um `id` novo. */
  description: z.string().trim().max(120).optional().catch(undefined),
});

export type CatalogBoost = z.infer<typeof boostSchema>;

/** Formato gravado em `listings.catalog_boosts`. */
export const catalogBoostsSchema = z.object({
  own: z.array(boostSchema),
  /** `null` quando a resposta não trouxe as vantagens do vencedor. */
  winner: z.array(boostSchema).nullable(),
});

export type CatalogBoosts = z.infer<typeof catalogBoostsSchema>;

/**
 * Lista de vantagens do ML. Só a v2 manda lista; a v1 mandava um objeto de
 * booleanos, que não diz se a condição falta ou não se aplica: vira `null`.
 * Item com estado desconhecido é descartado, sem derrubar os outros.
 */
function readBoostList(value: unknown): CatalogBoost[] | null {
  if (!Array.isArray(value)) return null;
  return value.flatMap((entry) => {
    const parsed = boostSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Vantagens do anúncio e do vencedor; `null` sem as do anúncio. */
export function readCatalogBoosts(payload: Record<string, unknown>): CatalogBoosts | null {
  const own = readBoostList(payload.boosts);
  if (own === null) return null;
  const winner = payload.winner;
  const winnerBoosts =
    typeof winner === "object" && winner !== null
      ? readBoostList((winner as { boosts?: unknown }).boosts)
      : null;
  return { own, winner: winnerBoosts };
}

/** Leitura do que está no banco: formato inválido vira `null`, nunca erro. */
export function parseStoredCatalogBoosts(value: unknown): CatalogBoosts | null {
  const parsed = catalogBoostsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
