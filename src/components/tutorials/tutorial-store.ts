"use client";

import { useCallback, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getTutorial, TOUR_QUERY_PARAM, type TutorialKey } from "@/lib/tutorials/tutorial-registry";

/**
 * Estado mínimo do tutorial guiado: um tour por vez na aba. Qualquer componente
 * começa um tour (`startTutorial`) e o `TutorialHost`, montado no layout do
 * dashboard, mostra o tour ativo.
 */

/** Tour em andamento. `startedAt` faz o tour recomeçar do 1º passo se for aberto de novo. */
export type ActiveTutorial = { key: TutorialKey; startedAt: number };

let active: ActiveTutorial | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function startTutorial(key: TutorialKey): void {
  active = { key, startedAt: Date.now() };
  emit();
}

export function stopTutorial(): void {
  active = null;
  emit();
}

export function isTutorialActive(): boolean {
  return active != null;
}

export function useActiveTutorial(): ActiveTutorial | null {
  return useSyncExternalStore(
    subscribe,
    () => active,
    () => null,
  );
}

/**
 * "Fazer o tour" de qualquer página: na página do tour começa na hora; em
 * outra, navega até ela com `?tour=` (o `TutorialAutoStart` de lá abre).
 */
export function useReplayTutorial(): (key: TutorialKey) => void {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    (key: TutorialKey) => {
      const { path } = getTutorial(key);
      if (!path || path === pathname) startTutorial(key);
      else router.push(`${path}?${TOUR_QUERY_PARAM}=${encodeURIComponent(key)}`);
    },
    [router, pathname],
  );
}

// ─── Nesta visita ─────────────────────────────────────────────────────────
// Depois de fechado (seja qual for a escolha), o tour não reaparece sozinho na
// mesma sessão do navegador: navegar de volta para a página não o reabre.

const SESSION_PREFIX = "maipo:tutorial:";

function sessionKey(key: TutorialKey, version: number): string {
  return `${SESSION_PREFIX}${key}:v${version}`;
}

/** Marca o tour como resolvido nesta visita. `false` se o navegador bloqueou o armazenamento. */
export function markHandledThisSession(key: TutorialKey, version: number): boolean {
  try {
    window.sessionStorage.setItem(sessionKey(key, version), "1");
    return true;
  } catch {
    return false;
  }
}

export function wasHandledThisSession(key: TutorialKey, version: number): boolean {
  try {
    return window.sessionStorage.getItem(sessionKey(key, version)) === "1";
  } catch {
    return false;
  }
}
