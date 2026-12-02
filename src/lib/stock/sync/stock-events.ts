import { sseStreamResponse, type SseActionEvent } from "@/lib/api/sse-stream-response";

type StockProgress = {
  phase: "listings" | "orders" | "positions" | "saving";
  done?: number;
  total?: number;
};

/** Eventos SSE das ações longas do estoque (ativação, sincronizar). */
export type StockStreamEvent<TDone = unknown> = SseActionEvent<StockProgress, TDone>;

/** Corpo SSE das ações longas do estoque. */
export const stockStreamResponse = <TDone>(
  ...args: Parameters<typeof sseStreamResponse<StockProgress, TDone>>
): Response => sseStreamResponse<StockProgress, TDone>(...args);
