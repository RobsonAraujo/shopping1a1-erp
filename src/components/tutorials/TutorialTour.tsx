"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Card } from "@/components/ui/card";
import { TutorialClosingCard } from "@/components/tutorials/TutorialClosingCard";
import { TutorialStepCard } from "@/components/tutorials/TutorialStepCard";
import { MOBILE_MAX_WIDTH, placeTourCard, SCREEN_MARGIN, type Rect } from "@/lib/tutorials/tutorial-placement";
import { stepTargets } from "@/lib/tutorials/tutorial-registry";
import type { TutorialDefinition, TutorialResult } from "@/lib/tutorials/tutorial-types";

/** Folga em volta do alvo destacado. */
const SPOTLIGHT_PADDING = 8;
const CARD_MAX_WIDTH = 384;
/** Altura usada até o cartão ser medido. */
const CARD_FALLBACK_HEIGHT = 280;
/** Duração da rolagem suave até o alvo: o destaque acompanha quadro a quadro. */
const FOLLOW_SCROLL_MS = 700;

const emptySubscribe = () => () => {};

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && window.getComputedStyle(el).visibility !== "hidden";
}

/** O primeiro elemento visível entre as âncoras `data-tour` do passo. */
export function findTourTarget(ids: readonly string[]): HTMLElement | null {
  for (const id of ids) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)) {
      if (isVisible(el)) return el;
    }
  }
  return null;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function viewportSize() {
  return { width: window.innerWidth, height: window.innerHeight };
}

function padded(rect: DOMRect): Rect {
  return {
    top: rect.top - SPOTLIGHT_PADDING,
    left: rect.left - SPOTLIGHT_PADDING,
    width: rect.width + 2 * SPOTLIGHT_PADDING,
    height: rect.height + 2 * SPOTLIGHT_PADDING,
  };
}

/**
 * Tutorial guiado: escurece a tela, destaca a parte explicada e mostra o
 * cartão do passo. A página fica bloqueada (só o cartão responde). Esc pula;
 * ← e → navegam. No fim, ou ao pular, o cartão de encerramento pergunta se o
 * tour pode sumir ou volta na próxima visita.
 */
export function TutorialTour({
  tutorial,
  onClose,
}: {
  tutorial: TutorialDefinition;
  onClose: (result: TutorialResult) => void;
}) {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [index, setIndex] = useState(0);
  const [closing, setClosing] = useState<{ finished: boolean } | null>(null);
  const [spot, setSpot] = useState<Rect | null>(null);
  const [viewport, setViewport] = useState(() =>
    typeof window === "undefined" ? { width: 1280, height: 800 } : viewportSize(),
  );
  const [cardHeight, setCardHeight] = useState(CARD_FALLBACK_HEIGHT);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const total = tutorial.steps.length;
  const step = tutorial.steps[index];

  const next = useCallback(() => {
    if (index < total - 1) setIndex(index + 1);
    else setClosing({ finished: true });
  }, [index, total]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  const skip = useCallback(() => setClosing({ finished: false }), []);

  // Destaque: acha o alvo, rola até ele e acompanha rolagem e redimensionamento.
  useEffect(() => {
    const target = closing ? null : findTourTarget(stepTargets(step));
    let frame = 0;
    if (!target) {
      frame = requestAnimationFrame(() => setSpot(null));
      return () => cancelAnimationFrame(frame);
    }
    target.scrollIntoView?.({ block: "center", inline: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    const update = () => setSpot(padded(target.getBoundingClientRect()));
    const followUntil = performance.now() + FOLLOW_SCROLL_MS;
    const follow = () => {
      update();
      if (performance.now() < followUntil) frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    const observer = new ResizeObserver(onMove);
    observer.observe(target);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
      observer.disconnect();
    };
  }, [step, closing]);

  useEffect(() => {
    const onResize = () => setViewport(viewportSize());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Altura real do cartão, para posicionar sem cobrir o destaque (o observador avisa ao começar a observar).
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setCardHeight(el.offsetHeight || CARD_FALLBACK_HEIGHT));
    observer.observe(el);
    return () => observer.disconnect();
  }, [mounted]);

  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, [index, closing, mounted]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (closing) onClose("postponed");
        else skip();
      } else if (!closing && e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (!closing && e.key === "ArrowLeft") {
        e.preventDefault();
        back();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closing, next, back, skip, onClose]);

  if (!mounted) return null;

  const narrow = viewport.width < MOBILE_MAX_WIDTH;
  const cardWidth = narrow
    ? viewport.width - 2 * SCREEN_MARGIN
    : Math.min(CARD_MAX_WIDTH, viewport.width - 2 * SCREEN_MARGIN);
  const placement = placeTourCard(spot, { width: cardWidth, height: cardHeight }, viewport);

  return createPortal(
    <div className="fixed inset-0 z-[140]">
      {spot ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-xl ring-2 ring-[var(--primary)] transition-all duration-300 motion-reduce:transition-none"
          style={{
            top: spot.top,
            left: spot.left,
            width: spot.width,
            height: spot.height,
            boxShadow: "0 0 0 9999px var(--scrim)",
          }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-[var(--scrim)]" />
      )}
      <Card
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed rounded-2xl p-5 shadow-xl transition-[top,left] duration-300 motion-reduce:transition-none sm:shadow-xl"
        style={{ top: placement.top, left: placement.left, width: cardWidth }}
      >
        {closing ? (
          <TutorialClosingCard
            tutorialKey={tutorial.key}
            replayHint={tutorial.replayHint}
            finished={closing.finished}
            titleId={titleId}
            primaryRef={primaryRef}
            onDismiss={() => onClose(closing.finished ? "completed" : "skipped")}
            onPostpone={() => onClose("postponed")}
          />
        ) : (
          <TutorialStepCard
            step={step}
            tutorialTitle={tutorial.title}
            index={index}
            total={total}
            titleId={titleId}
            primaryRef={primaryRef}
            onNext={next}
            onBack={back}
            onSkip={skip}
          />
        )}
      </Card>
    </div>,
    document.body,
  );
}
