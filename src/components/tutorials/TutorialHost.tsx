"use client";

import { TutorialTour } from "@/components/tutorials/TutorialTour";
import { markHandledThisSession, stopTutorial, useActiveTutorial } from "@/components/tutorials/tutorial-store";
import { getTutorial, type TutorialKey } from "@/lib/tutorials/tutorial-registry";
import type { TutorialResult } from "@/lib/tutorials/tutorial-types";

/** Grava "Pode sumir". Sem rede, o marcador da sessão já evita repetir nesta visita. */
async function saveTutorialView(key: TutorialKey, version: number, outcome: "completed" | "skipped"): Promise<boolean> {
  try {
    const res = await fetch("/api/tutorials/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, version, outcome }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Mostra o tutorial guiado ativo. Montado uma vez no layout do dashboard;
 * quem começa um tour é a página (`TutorialAutoStart`) ou um botão
 * ("Fazer o tour").
 */
export function TutorialHost() {
  const active = useActiveTutorial();
  if (!active) return null;
  const tutorial = getTutorial(active.key);

  function close(result: TutorialResult) {
    if (!active) return;
    stopTutorial();
    // Qualquer escolha vale para esta visita: o tour não reaparece ao navegar.
    markHandledThisSession(active.key, tutorial.version);
    if (result !== "postponed") void saveTutorialView(active.key, tutorial.version, result);
  }

  return <TutorialTour key={active.startedAt} tutorial={tutorial} onClose={close} />;
}
