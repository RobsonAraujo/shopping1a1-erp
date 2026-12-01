import { CircleHelp, CirclePlay, type LucideIcon } from "lucide-react";
import { splitTutorialText, type TutorialIconName } from "@/lib/tutorials/tutorial-text";

const ICONS: Record<TutorialIconName, { icon: LucideIcon; label: string }> = {
  ajuda: { icon: CircleHelp, label: "ícone de ajuda" },
  tour: { icon: CirclePlay, label: "ícone do tour" },
};

/**
 * Texto do tutorial com os ícones no meio da frase (`{ajuda}`, `{tour}`),
 * desenhados com a cara do botão de verdade para a pessoa reconhecer na tela.
 */
export function TutorialText({ text }: { text: string }) {
  return (
    <>
      {splitTutorialText(text).map((part, index) => {
        if (part.kind === "text") return <span key={index}>{part.value}</span>;
        const { icon: Icon, label } = ICONS[part.name];
        return (
          <span
            key={index}
            role="img"
            aria-label={label}
            className="mx-0.5 inline-flex size-5 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--card)] align-[-0.3em] text-[var(--foreground)]"
          >
            <Icon className="size-3.5" aria-hidden />
          </span>
        );
      })}
    </>
  );
}
