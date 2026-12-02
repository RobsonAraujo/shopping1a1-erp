import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { within } from "@testing-library/dom";
import { PowerOff } from "lucide-react";
import { act, renderIntoDocument } from "@/test-setup/render";
import {
  KanbanCardMenu,
  type KanbanCardExtraAction,
} from "@/components/kanban/KanbanCardMenu";
import type { KanbanColumnRow } from "@/components/kanban/hooks/use-kanban-columns";

const COLUMNS: KanbanColumnRow[] = [
  { id: "c1", kind: "full", label: "A agendar", position: 0, isLocked: true, isCollapsed: false },
  { id: "c2", kind: "full", label: "Agendado", position: 1, isLocked: false, isCollapsed: false },
];

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

function render(extraActions?: readonly KanbanCardExtraAction[]) {
  const view = renderIntoDocument(
    <KanbanCardMenu
      cardLabel="SKU-1"
      columns={COLUMNS}
      currentColumnId="c1"
      isFirst
      isLast={false}
      onAction={() => {}}
      extraActions={extraActions}
    />,
  );
  cleanup = view.unmount;
  // O conteúdo do Popover vai para um portal no `body`.
  const screen = within(document.body);
  act(() => {
    screen.getByRole("button", { name: "Ações de SKU-1" }).click();
  });
  return screen;
}

describe("KanbanCardMenu", () => {
  it("sem ações extras, só oferece mover", () => {
    const screen = render();
    assert.ok(screen.getByRole("button", { name: "Mover para o fim" }));
    assert.equal(screen.queryByRole("button", { name: "Desativar produto" }), null);
  });

  it("mostra a ação extra, chama onSelect e fecha o menu", () => {
    const onSelect = mock.fn();
    const screen = render([
      { id: "deactivate", label: "Desativar produto", icon: PowerOff, destructive: true, onSelect },
    ]);
    act(() => {
      screen.getByRole("button", { name: "Desativar produto" }).click();
    });
    assert.equal(onSelect.mock.callCount(), 1);
    assert.equal(screen.queryByRole("button", { name: "Mover para o fim" }), null);
  });
});
