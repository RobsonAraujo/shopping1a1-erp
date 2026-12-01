/**
 * Onde o cartão do passo fica em relação ao destaque (lógica pura).
 *
 * - Sem alvo: no centro.
 * - Celular (tela estreita): preso embaixo, ou em cima quando o alvo está na
 *   metade de baixo da tela (o cartão nunca cobre o destaque).
 * - Desktop: abaixo do alvo; sem espaço, acima; depois à direita, à esquerda;
 *   e, se o alvo ocupa a tela toda, no centro. Sempre dentro da tela.
 */

export type Rect = { top: number; left: number; width: number; height: number };
export type Size = { width: number; height: number };

export type CardSide = "center" | "bottom" | "top" | "right" | "left" | "dock-bottom" | "dock-top";
export type CardPlacement = { top: number; left: number; side: CardSide };

/** Abaixo disto o cartão ocupa a largura toda e fica preso numa borda. */
export const MOBILE_MAX_WIDTH = 640;
/** Distância mínima das bordas da tela. */
export const SCREEN_MARGIN = 12;
/** Distância entre o destaque e o cartão. */
export const TARGET_GAP = 16;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function centered(card: Size, viewport: Size): CardPlacement {
  return {
    top: clamp((viewport.height - card.height) / 2, SCREEN_MARGIN, viewport.height - card.height - SCREEN_MARGIN),
    left: clamp((viewport.width - card.width) / 2, SCREEN_MARGIN, viewport.width - card.width - SCREEN_MARGIN),
    side: "center",
  };
}

export function placeTourCard(target: Rect | null, card: Size, viewport: Size): CardPlacement {
  if (!target) return centered(card, viewport);

  if (viewport.width < MOBILE_MAX_WIDTH) {
    const targetCenter = target.top + target.height / 2;
    return targetCenter < viewport.height / 2
      ? { top: viewport.height - card.height - SCREEN_MARGIN, left: SCREEN_MARGIN, side: "dock-bottom" }
      : { top: SCREEN_MARGIN, left: SCREEN_MARGIN, side: "dock-top" };
  }

  const maxLeft = viewport.width - card.width - SCREEN_MARGIN;
  const maxTop = viewport.height - card.height - SCREEN_MARGIN;
  const alignedLeft = clamp(target.left + target.width / 2 - card.width / 2, SCREEN_MARGIN, maxLeft);
  const alignedTop = clamp(target.top + target.height / 2 - card.height / 2, SCREEN_MARGIN, maxTop);

  const below = target.top + target.height + TARGET_GAP;
  if (below + card.height <= viewport.height - SCREEN_MARGIN) return { top: below, left: alignedLeft, side: "bottom" };

  const above = target.top - TARGET_GAP - card.height;
  if (above >= SCREEN_MARGIN) return { top: above, left: alignedLeft, side: "top" };

  const right = target.left + target.width + TARGET_GAP;
  if (right + card.width <= viewport.width - SCREEN_MARGIN) return { top: alignedTop, left: right, side: "right" };

  const left = target.left - TARGET_GAP - card.width;
  if (left >= SCREEN_MARGIN) return { top: alignedTop, left, side: "left" };

  return centered(card, viewport);
}
