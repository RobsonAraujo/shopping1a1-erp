"use client";

import { useState } from "react";
import { StickyNote, X } from "lucide-react";
import { QuickNotes } from "@/components/shared/QuickNotes";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { kanbanNotesConfig } from "@/config/kanban";
import type { KanbanBoardNoteView } from "@/lib/kanban/kanban-notes";
import { OVERLAY_HEADER_ACTIVE_CLASS, OVERLAY_HEADER_BUTTON_CLASS } from "@/lib/ui/overlay-header";
import { cn } from "@/lib/utils";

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
      aria-haspopup="dialog"
      aria-expanded={open}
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
  onOpenChange: (open: boolean) => void;
  notes: readonly KanbanBoardNoteView[];
  adding: boolean;
  onAdd: (text: string) => Promise<boolean>;
  onRemove: (id: string) => void;
};

/**
 * Notas avulsas do quadro numa gaveta lateral: desliza da direita por cima do
 * quadro, com o fundo escurecido (Esc, clique fora ou o X fecham).
 *
 * Fica sempre montado, mesmo fechado, para o rascunho não sumir ao fechar e
 * reabrir.
 */
export function KanbanNotesPanel({
  open,
  onOpenChange,
  notes,
  adding,
  onAdd,
  onRemove,
}: KanbanNotesPanelProps) {
  const [draft, setDraft] = useState("");

  async function handleAdd() {
    if (await onAdd(draft.trim())) setDraft("");
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" hideClose className="text-[var(--foreground)]">
        <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="min-w-0">
            <SheetTitle className="text-sm font-semibold">{PANEL_TITLE}</SheetTitle>
            <SheetDescription className="mt-0.5 text-xs">{PANEL_HINT}</SheetDescription>
          </div>
          <SheetClose asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Fechar notas">
              <X className="size-4" aria-hidden />
            </Button>
          </SheetClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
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
        </div>
      </SheetContent>
    </Sheet>
  );
}
