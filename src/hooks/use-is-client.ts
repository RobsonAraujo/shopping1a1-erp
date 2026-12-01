"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/**
 * `true` só no navegador, depois da hidratação. Para o que depende do
 * `document`, como um portal no `body`: no servidor (e no primeiro render do
 * client) devolve `false`, então a hidratação bate.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}
