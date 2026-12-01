import { estoqueInventario } from "@/lib/tutorials/content/estoque/inventario";
import { estoquePosicao } from "@/lib/tutorials/content/estoque/posicao";
import type { TutorialDefinition, TutorialStep } from "@/lib/tutorials/tutorial-types";

/**
 * Todos os tutoriais guiados. Tutorial novo: um arquivo na pasta da feature
 * em `content/` (ex.: `content/estoque/posicao.ts`) e uma linha aqui (ver
 * `README.md`).
 */
const REGISTRY = {
  "estoque-posicao": estoquePosicao,
  "estoque-inventario": estoqueInventario,
} as const;

export type TutorialKey = keyof typeof REGISTRY;

export const TUTORIALS: Record<TutorialKey, TutorialDefinition> = REGISTRY;

/** As chaves, no formato do `z.enum` da rota. */
export const TUTORIAL_KEYS = Object.keys(TUTORIALS) as [TutorialKey, ...TutorialKey[]];

export function getTutorial(key: TutorialKey): TutorialDefinition {
  return TUTORIALS[key];
}

export function isTutorialKey(value: string): value is TutorialKey {
  return Object.hasOwn(TUTORIALS, value);
}

/** Começa sozinho quando o login ainda não viu esta versão (`seenVersion`: a maior vista). */
export function shouldAutoStart(tutorial: Pick<TutorialDefinition, "version">, seenVersion: number | null): boolean {
  return seenVersion == null || seenVersion < tutorial.version;
}

/** As âncoras de um passo, na ordem de preferência. */
export function stepTargets(step: Pick<TutorialStep, "target">): readonly string[] {
  if (!step.target) return [];
  return typeof step.target === "string" ? [step.target] : step.target;
}

/** Parâmetro da URL que abre o tour (link para quem usa o mesmo login, e o "Fazer o tour"). */
export const TOUR_QUERY_PARAM = "tour";

/** Link que abre o tour na página: mandar para quem usa o mesmo login. */
export function tutorialLink(origin: string, pathname: string, key: string): string {
  return `${origin}${pathname}?${TOUR_QUERY_PARAM}=${encodeURIComponent(key)}`;
}
