"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  isTutorialActive,
  startTutorial,
  wasHandledThisSession,
} from "@/components/tutorials/tutorial-store";
import { getTutorial, shouldAutoStart, TOUR_QUERY_PARAM, type TutorialKey } from "@/lib/tutorials/tutorial-registry";

/** Espera a página assentar (layout, imagens) antes de destacar. */
const START_DELAY_MS = 600;

/**
 * Começa o tour da página sozinho quando este login ainda não viu esta versão
 * (e não foi resolvido nesta visita), ou na hora com `?tour=<chave>` (link
 * mandado por quem usa o mesmo login, ou o "Fazer o tour" de outra página).
 * Use dentro de `<Suspense>`: lê a URL.
 */
export function TutorialAutoStart({
  tutorialKey,
  seenVersion,
  auto = true,
}: {
  tutorialKey: TutorialKey;
  /** A maior versão já vista por este login (`loadSeenTutorialVersion`). */
  seenVersion: number | null;
  /** `false`: só abre pelo link ou pelo botão (ex.: contagem já aprovada). */
  auto?: boolean;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const forced = searchParams.get(TOUR_QUERY_PARAM) === tutorialKey;

  useEffect(() => {
    const { version } = getTutorial(tutorialKey);
    const shouldStart =
      forced || (auto && shouldAutoStart({ version }, seenVersion) && !wasHandledThisSession(tutorialKey, version));
    if (!shouldStart) return;
    const timer = window.setTimeout(() => {
      if (!forced && isTutorialActive()) return;
      startTutorial(tutorialKey);
      if (!forced) return;
      // Tira o ?tour da URL: recarregar a página não reabre o tour.
      const rest = new URLSearchParams(searchParams.toString());
      rest.delete(TOUR_QUERY_PARAM);
      const query = rest.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }, START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [auto, forced, pathname, router, searchParams, seenVersion, tutorialKey]);

  return null;
}
