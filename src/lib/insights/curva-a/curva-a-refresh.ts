import {
  CURVA_A_PAYLOAD_VERSION,
  type CurvaAPayload,
} from "@/lib/insights/curva-a/curva-a-payload";
import { buildCurvaAPayload } from "@/lib/insights/curva-a/curva-a-rank";
import {
  createCurvaASalesAccumulator,
  resolveCurvaAWindow,
  type CurvaAWindow,
} from "@/lib/insights/curva-a/curva-a-sales";
import type { OrderSearchOrder } from "@/lib/mercadolibre/types";

export type CurvaARefreshProgress = { done: number; total: number | null };

/**
 * - `updated`: leu os pedidos e gravou;
 * - `fresh`: já havia resultado até ontem, nada foi lido;
 * - `busy`: outra aba ou pessoa está lendo agora.
 */
export type CurvaARefreshResult = { status: "updated" | "fresh" | "busy" };

export type CurvaAClaim = "claimed" | "fresh" | "busy";

/** O que a atualização precisa do mundo de fora (`curva-a-store.ts` é a versão de verdade). */
export type CurvaARefreshDeps = {
  /** Reserva a leitura deste dia, se ninguém leu nem está lendo. */
  claim(target: { periodEnd: string; version: number; now: Date }): Promise<CurvaAClaim>;
  save(payload: CurvaAPayload, version: number): Promise<void>;
  /** Solta a reserva sem gravar: o resultado anterior continua valendo. */
  release(): Promise<void>;
  readOrders(
    window: CurvaAWindow,
    onOrders: (orders: OrderSearchOrder[]) => void,
    onProgress: (progress: { fetched: number; total: number | null }) => void,
  ): Promise<void>;
  loadPrincipalOf(): Promise<(mlItemId: string) => string>;
  loadImages(mlItemIds: string[]): Promise<Map<string, string>>;
};

/**
 * Lê os pedidos dos dois períodos e grava a curva A. Roda no máximo uma vez
 * por dia por vendedor, e só quando alguém abre a página.
 */
export async function refreshCurvaA(
  deps: CurvaARefreshDeps,
  options: { now?: Date; onProgress?: (progress: CurvaARefreshProgress) => void } = {},
): Promise<CurvaARefreshResult> {
  const now = options.now ?? new Date();
  const window = resolveCurvaAWindow(now);
  const version = CURVA_A_PAYLOAD_VERSION;

  const claim = await deps.claim({ periodEnd: window.periodEnd, version, now });
  if (claim !== "claimed") return { status: claim };

  const startedMs = Date.now();
  let ordersRead = 0;
  try {
    const sales = createCurvaASalesAccumulator(window);
    await deps.readOrders(window, sales.add, ({ fetched, total }) => {
      ordersRead = fetched;
      options.onProgress?.({ done: fetched, total });
    });

    const payload = buildCurvaAPayload(sales.listings(), window, await deps.loadPrincipalOf());
    const images = await deps.loadImages(
      [...payload.products, ...payload.leftCurve].map((product) => product.mlItemId),
    );
    const withImage = <T extends { mlItemId: string }>(product: T) => ({
      ...product,
      imageUrl: images.get(product.mlItemId) ?? null,
    });
    await deps.save(
      {
        ...payload,
        products: payload.products.map(withImage),
        leftCurve: payload.leftCurve.map(withImage),
      },
      version,
    );
  } catch (error) {
    await deps.release();
    throw error;
  }

  console.info(`[curva-a] orders=${ordersRead} ms=${Date.now() - startedMs}`);
  return { status: "updated" };
}
