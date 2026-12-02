/** Evento de uma ação longa transmitida por SSE: progresso, fim ou erro. */
export type SseActionEvent<TProgress, TDone> =
  | ({ type: "progress" } & TProgress)
  | { type: "done"; result: TDone }
  | { type: "error"; message: string };

/**
 * Corpo SSE padrão: roda `work`, repassa o progresso e fecha com `done` ou
 * `error` (código já mapeado para mensagem no cliente, `api-client-error.ts`).
 * `mapError` devolve `null` para terminar sem avisar.
 */
export function sseStreamResponse<TProgress, TDone>(
  request: Request,
  work: (send: (event: SseActionEvent<TProgress, TDone>) => void) => Promise<TDone>,
  mapError: (error: unknown) => string | null,
): Response {
  const encoder = new TextEncoder();
  let closed = false;
  const readable = new ReadableStream({
    async start(controller) {
      const send = (event: SseActionEvent<TProgress, TDone>) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      try {
        const result = await work(send);
        send({ type: "done", result });
      } catch (e) {
        const message = mapError(e);
        if (message && !request.signal.aborted) send({ type: "error", message });
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
