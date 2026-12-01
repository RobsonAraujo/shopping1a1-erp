"use client";

import { cva } from "class-variance-authority";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORY_BORDER_COLOR, CATEGORY_ROW_TINT_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

export type QuickNote = { id: string; text: string };

/** `plain`: cartão cinza (Notas rápidas da Home). `sticky`: bloquinho tipo
 * post-it (notas do quadro no Kanban). */
export type QuickNotesVariant = "plain" | "sticky";

const noteItemVariants = cva("group flex items-start gap-2 p-2.5", {
  variants: {
    variant: {
      plain: "rounded-2xl bg-[var(--muted)]",
      sticky: cn("rounded-lg shadow-sm", CATEGORY_ROW_TINT_CLASS.amber),
    },
  },
  defaultVariants: { variant: "plain" },
});

const draftFieldVariants = cva("max-h-48 resize-none", {
  variants: {
    variant: {
      // Igual ao campo de antes da Home: cinza, sem borda.
      plain: "rounded-2xl border-0 bg-[var(--muted)] p-3 shadow-none",
      sticky: "",
    },
  },
  defaultVariants: { variant: "plain" },
});

/** Faixa à esquerda do post-it, desenhada com `box-shadow` (como o
 * `CATEGORY_BORDER_COLOR` foi feito para ser usado). */
const STICKY_STRIPE_STYLE = { boxShadow: `inset 3px 0 0 ${CATEGORY_BORDER_COLOR.amber}` };

function notePreview(text: string): string {
  const firstLine = text.split("\n", 1)[0] ?? "";
  return firstLine.length > 40 ? `${firstLine.slice(0, 40)}…` : firstLine;
}

/**
 * Escrever e apagar notas curtas: campo + "Adicionar" (ou Cmd/Ctrl+Enter) e a
 * lista com um X por nota. Não guarda nada: quem usa decide onde a nota mora
 * (a Home no navegador, o Kanban no banco) e é dono do rascunho.
 */
export function QuickNotes({
  notes,
  draft,
  onDraftChange,
  onAdd,
  onRemove,
  adding = false,
  maxLength,
  variant = "plain",
  className,
}: {
  notes: readonly QuickNote[];
  draft: string;
  onDraftChange: (value: string) => void;
  /** Chamado com o rascunho já conferido (não vazio). Lê `draft` de quem usa. */
  onAdd: () => void;
  onRemove: (id: string) => void;
  /** A nota está sendo salva: trava o botão e o atalho. */
  adding?: boolean;
  maxLength?: number;
  variant?: QuickNotesVariant;
  className?: string;
}) {
  const canAdd = draft.trim().length > 0 && !adding;

  function submit() {
    if (canAdd) onAdd();
  }

  return (
    <div className={className}>
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Textarea
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder="Escreva uma nota... (Cmd/Ctrl+Enter pra adicionar)"
          rows={2}
          maxLength={maxLength}
          aria-label="Nova nota"
          className={draftFieldVariants({ variant })}
        />
        <Button type="submit" size="sm" variant="secondary" className="self-end" disabled={!canAdd}>
          <Plus className="size-4" aria-hidden />
          {adding ? "Adicionando…" : "Adicionar"}
        </Button>
      </form>

      {notes.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {notes.map((note) => (
            <li
              key={note.id}
              className={noteItemVariants({ variant })}
              style={variant === "sticky" ? STICKY_STRIPE_STYLE : undefined}
            >
              <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm text-[var(--foreground)]">
                {note.text}
              </p>
              <button
                type="button"
                onClick={() => onRemove(note.id)}
                aria-label={`Apagar nota "${notePreview(note.text)}"`}
                className="shrink-0 cursor-pointer rounded-full p-1 text-[var(--muted-foreground)] opacity-0 transition-opacity hover:text-[var(--destructive)] group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
