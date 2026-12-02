"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { consumeSSEStream } from "@/hooks/use-sse-stream";
import { formatApiErrorMessage, readApiError } from "@/lib/api/api-client-error";
import type { SseActionEvent } from "@/lib/api/sse-stream-response";
import type {
  CurvaARefreshProgress,
  CurvaARefreshResult,
} from "@/lib/insights/curva-a/curva-a-refresh";

const ENDPOINT = "/api/insights/curva-a/refresh";
/** Outra aba está lendo: pergunta de novo até ela terminar. */
const BUSY_RETRY_MS = 5_000;

async function requestRefresh(
  onProgress: (progress: CurvaARefreshProgress) => void,
): Promise<CurvaARefreshResult["status"]> {
  const response = await fetch(ENDPOINT, { method: "POST" });
  if (!response.ok) throw new Error(await readApiError(response, "curva_a_refresh_failed"));

  let status: CurvaARefreshResult["status"] | null = null;
  await consumeSSEStream<SseActionEvent<CurvaARefreshProgress, CurvaARefreshResult>>(
    response,
    (event) => {
      if (event.type === "progress") onProgress({ done: event.done, total: event.total });
      else if (event.type === "done") status = event.result.status;
      else throw new Error(event.message);
    },
  );
  // A função pode ser encerrada no meio e o stream fecha sem avisar.
  if (status === null) throw new Error("curva_a_refresh_failed");
  return status;
}

/**
 * Pede a leitura do dia ao abrir a página e recarrega os dados quando ela
 * termina. Sair da página não cancela: a leitura fica gravada.
 */
export function useCurvaARefresh() {
  const router = useRouter();
  const [progress, setProgress] = useState<CurvaARefreshProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startOpening] = useTransition();
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const run = useCallback(
    async function attempt(): Promise<void> {
      try {
        const status = await requestRefresh((value) => {
          if (activeRef.current) setProgress(value);
        });
        if (!activeRef.current) return;
        if (status === "busy") {
          timerRef.current = window.setTimeout(() => void attempt(), BUSY_RETRY_MS);
          return;
        }
        startOpening(() => router.refresh());
      } catch (e) {
        if (!activeRef.current) return;
        setError(formatApiErrorMessage(e instanceof Error ? e.message : "curva_a_refresh_failed"));
      }
    },
    [router],
  );

  useEffect(() => {
    activeRef.current = true;
    // Agendado para a montagem dupla do modo estrito não pedir duas vezes.
    timerRef.current = window.setTimeout(() => void run(), 0);
    return () => {
      activeRef.current = false;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [run]);

  const retry = useCallback(() => {
    setError(null);
    setProgress(null);
    void run();
  }, [run]);

  return { progress, error, retry };
}
