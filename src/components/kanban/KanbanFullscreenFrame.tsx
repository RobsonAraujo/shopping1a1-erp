"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { KanbanNotesPanel, KanbanNotesToggle } from "@/components/kanban/KanbanNotesPanel";
import { DashboardNav } from "@/components/shared/DashboardNav";
import { MobileDashboardMenu } from "@/components/shared/MobileDashboardMenu";
import { Button } from "@/components/ui/button";
import type { OperationCycleKind } from "@/generated/prisma/client";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { useKanbanBoardNotes } from "@/hooks/use-kanban-board-notes";
import { usePersistedOpen } from "@/hooks/use-persisted-open";
import type { KanbanBoardNoteView } from "@/lib/kanban/kanban-notes";
import { OVERLAY_HEADER_BUTTON_CLASS } from "@/lib/ui/overlay-header";

/**
 * Painel de notas aberto ou fechado. No desktop é lembrado por pessoa e por
 * quadro (fica aberto ao voltar); no celular o `Sheet` cobre o quadro, então
 * sempre começa fechado.
 */
function useNotesPanelOpen(kind: OperationCycleKind) {
  const mobile = useIsMobile();
  const docked = usePersistedOpen(`kanban-notes-open-${kind}`, false);
  const [sheetOpen, setSheetOpen] = useState(false);
  return {
    mobile,
    open: mobile ? sheetOpen : docked.open,
    toggle: () => (mobile ? setSheetOpen((value) => !value) : docked.toggle()),
    close: () => (mobile ? setSheetOpen(false) : docked.setOpen(false)),
  };
}

/** Quadro em tela cheia (estilo Trello) dos Kanbans de Compras e Operações
 * Full — é o único modo desses boards. Cobre o layout do dashboard, então a
 * própria barra do quadro traz o menu principal (no celular, o ☰) e o botão
 * das notas do quadro. */
export function KanbanFullscreenFrame({
  title,
  count,
  background,
  notes: notesInput,
  children,
}: {
  title: string;
  count?: number;
  /** CSS `background` (cor sólida ou gradiente) do quadro — em tela cheia
   * cobre a viewport inteira, como no Trello. */
  background?: string;
  /** Notas avulsas deste quadro, já carregadas com a página. */
  notes: { kind: OperationCycleKind; initialNotes: KanbanBoardNoteView[] };
  children: React.ReactNode;
}) {
  const router = useRouter();
  const notes = useKanbanBoardNotes(notesInput.kind, notesInput.initialNotes);
  const notesPanel = useNotesPanelOpen(notesInput.kind);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex h-dvh flex-col bg-[var(--background)] max-sm:pb-[env(safe-area-inset-bottom)] sm:h-screen sm:pb-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={background ? { background } : undefined}
      />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-2 border-b border-white/10 bg-black/15 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-white backdrop-blur-md sm:gap-3 sm:px-6 sm:py-3 sm:pt-3">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={OVERLAY_HEADER_BUTTON_CLASS}
            onClick={() => router.back()}
            aria-label="Voltar"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </Button>
          <h2 className="min-w-0 truncate text-base font-semibold sm:shrink-0 sm:text-lg">{title}</h2>
          {count !== undefined ? (
            <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-xs tabular-nums">
              {count}
            </span>
          ) : null}
          <span aria-hidden className="ml-1 hidden h-5 w-px shrink-0 bg-white/25 sm:block" />
          <DashboardNav variant="overlay" />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <KanbanNotesToggle
              count={notes.notes.length}
              open={notesPanel.open}
              onToggle={notesPanel.toggle}
            />
            <MobileDashboardMenu triggerClassName={OVERLAY_HEADER_BUTTON_CLASS} />
          </div>
        </div>

        <div className="flex min-h-0 flex-1 sm:min-h-full">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden sm:min-h-full sm:overflow-visible">
            {children}
          </div>
          <KanbanNotesPanel
            open={notesPanel.open}
            mobile={notesPanel.mobile}
            onClose={notesPanel.close}
            notes={notes.notes}
            adding={notes.adding}
            onAdd={notes.add}
            onRemove={(id) => void notes.remove(id)}
          />
        </div>
      </div>
    </div>
  );
}
