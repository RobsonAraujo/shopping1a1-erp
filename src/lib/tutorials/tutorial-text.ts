/**
 * Ícones no meio do texto de um tutorial (lógica pura). Em vez de escrever
 * "use o ? ao lado do título", o conteúdo escreve `{ajuda}` e o cartão desenha
 * o ícone de verdade, com a cara do botão.
 *
 * - `{ajuda}`: o ícone de ajuda (o "?" ao lado do título).
 * - `{tour}`: o ícone do tour ("Fazer o tour", "Ver o tour").
 */

export const TUTORIAL_ICON_NAMES = ["ajuda", "tour"] as const;
export type TutorialIconName = (typeof TUTORIAL_ICON_NAMES)[number];

export type TutorialTextPart = { kind: "text"; value: string } | { kind: "icon"; name: TutorialIconName };

const TOKEN = /\{([a-z]+)\}/g;

export function isTutorialIconName(value: string): value is TutorialIconName {
  return (TUTORIAL_ICON_NAMES as readonly string[]).includes(value);
}

/** Quebra o texto nos ícones. Marcador desconhecido fica como texto (o teste de conteúdo barra). */
export function splitTutorialText(text: string): TutorialTextPart[] {
  const parts: TutorialTextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const name = match[1];
    if (!isTutorialIconName(name)) continue;
    const index = match.index ?? 0;
    if (index > last) parts.push({ kind: "text", value: text.slice(last, index) });
    parts.push({ kind: "icon", name });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", value: text.slice(last) });
  return parts;
}

/** Marcadores `{…}` do texto que não são ícones conhecidos. */
export function unknownTutorialTokens(text: string): string[] {
  return [...text.matchAll(TOKEN)].map((match) => match[1]).filter((name) => !isTutorialIconName(name));
}
