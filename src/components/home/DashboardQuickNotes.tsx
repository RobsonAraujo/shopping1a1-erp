"use client";

// (sem useState: o rascunho é persistido)
import { HomeWidgetCard } from "@/components/home/dashboard/HomeWidgetCard";
import { QuickNotes, type QuickNote } from "@/components/shared/QuickNotes";
import { usePersistedJson } from "@/hooks/use-persisted-json";
import { usePersistedOpen } from "@/hooks/use-persisted-open";

const EMPTY_NOTES: QuickNote[] = [];

export function DashboardQuickNotes() {
  const [notes, setNotes] = usePersistedJson<QuickNote[]>(
    "dashboard-quick-notes-list",
    EMPTY_NOTES,
  );
  const { open, toggle } = usePersistedOpen(
    "dashboard-quick-notes-open",
    false,
  );
  // Persistido, não `useState`: arrastar o card entre colunas remonta o widget
  // (dois containers React = dois pais), e uma nota meio digitada não pode
  // sumir por causa de um arrasto.
  const [draft, setDraft] = usePersistedJson<string>(
    "dashboard-quick-notes-draft",
    "",
  );

  function addNote() {
    const text = draft.trim();
    if (!text) return;
    setNotes([{ id: crypto.randomUUID(), text }, ...notes]);
    setDraft("");
  }

  function removeNote(id: string) {
    setNotes(notes.filter((note) => note.id !== id));
  }

  const status =
    notes.length === 0
      ? "Vazio — toque para escrever"
      : `${notes.length} nota${notes.length === 1 ? "" : "s"} salva${notes.length === 1 ? "" : "s"}`;

  return (
    <HomeWidgetCard
      definitionId="notas"
      status={status}
      collapsible
      open={open}
      onToggle={toggle}
    >
      <p className="text-xs text-[var(--muted-foreground)]">
        Use pro seu dia a dia, não pra guardar informação importante, e fica só
        neste navegador e some se trocar de aparelho ou limpar o cache.
      </p>

      <QuickNotes
        className="mt-3"
        notes={notes}
        draft={draft}
        onDraftChange={setDraft}
        onAdd={addNote}
        onRemove={removeNote}
      />
    </HomeWidgetCard>
  );
}
