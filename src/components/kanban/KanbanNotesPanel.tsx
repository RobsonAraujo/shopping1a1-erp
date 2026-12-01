"use client";

import { useState } from "react";
import { StickyNote, X } from "lucide-react";
import { QuickNotes } from "@/components/shared/QuickNotes";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { kanbanNotesConfig } from "@/config/kanban";
import type { KanbanBoardNoteView } from "@/lib/kanban/kanban-notes";
import { OVERLAY_HEADER_ACTIVE_CLASS, OVERLAY_HEADER_BUTTON_CLASS } from "@/lib/ui/overlay-header";
import { cn } from "@/lib/utils";

const PANEL_ID = "kanban-notes-panel";
const PANEL_TITLE = "Notas do quadro";
const PANEL_HINT = "Toda a equipe vê estas notas neste quadro.";

/** Botão "Notas" da barra do quadro, com a quantidade. */
export function KanbanNotesToggle({
  count,
  open,
  onToggle,
}: {
  count: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-expanded={open}
      aria-controls={PANEL_ID}
      onClick={onToggle}
      className={cn("gap-1.5", OVERLAY_HEADER_BUTTON_CLASS, open && OVERLAY_HEADER_ACTIVE_CLASS)}
    >
      <StickyNote className="size-4" aria-hidden />
      <span className="max-sm:sr-only">Notas</span>
      {count > 0 ? (
        <span className="rounded-full bg-white/20 px-1.5 text-[11px] tabular-nums">{count}</span>
      ) : null}
    </Button>
  );
}

type KanbanNotesPanelProps = {
  open: boolean;
  /** Celular: abre como `Sheet` por cima do quadro, em vez do painel ao lado. */
  mobile: boolean;
  onClose: () => void;
  notes: readonly KanbanBoardNoteView[];
  adding: boolean;
  onAdd: (text: string) => Promise<boolean>;
  onRemove: (id: string) => void;
};

/**
 * Notas avulsas do quadro. No desktop é um painel à direita, dentro do quadro
 * (o quadro encolhe, nada fica coberto); no celular, um `Sheet`.
 *
 * Fica sempre montado, mesmo fechado, para o rascunho não sumir ao fechar e
 * reabrir.
 */
export function KanbanNotesPanel({
  open,
  mobile,
  onClose,
  notes,
  adding,
  onAdd,
  onRemove,
}: KanbanNotesPanelProps) {
  const [draft, setDraft] = useState("");

  async function handleAdd() {
    if (await onAdd(draft.trim())) setDraft("");
  }

  const content = (
    <>
      <QuickNotes
        variant="sticky"
        notes={notes}
        draft={draft}
        onDraftChange={setDraft}
        onAdd={() => void handleAdd()}
        onRemove={onRemove}
        adding={adding}
        maxLength={kanbanNotesConfig.maxChars}
      />
      {notes.length === 0 ? (
        <p className="mt-4 text-center text-xs text-[var(--muted-foreground)]">
          Nenhuma nota ainda.
        </p>
      ) : null}
    </>
  );

  if (mobile) {
    return (
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <SheetContent id={PANEL_ID}>
          <SheetHeader>
            <SheetTitle>{PANEL_TITLE}</SheetTitle>
            <SheetDescription>{PANEL_HINT}</SheetDescription>
          </SheetHeader>
          <SheetBody>{content}</SheetBody>
        </SheetContent>
      </Sheet>
    );
  }

  if (!open) return null;

  return (
    <aside
      id={PANEL_ID}
      aria-label={PANEL_TITLE}
      className="flex w-80 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]"
    >
      <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{PANEL_TITLE}</h3>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{PANEL_HINT}</p>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label="Fechar notas">
          <X className="size-4" aria-hidden />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">{content}</div>
    </aside>
  );
}
