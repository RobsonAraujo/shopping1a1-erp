import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { within } from "@testing-library/dom";
import { act, renderIntoDocument } from "@/test-setup/render";
import { KanbanDeleteColumnDialog } from "@/components/kanban/columns/KanbanDeleteColumnDialog";
import type { DeleteColumnResult, KanbanColumnRow } from "@/components/kanban/hooks/use-kanban-columns";

const COLUMN: KanbanColumnRow = {
  id: "c2",
  kind: "full",
  label: "Separando",
  position: 1,
  isLocked: false,
  isCollapsed: false,
};
const OTHERS = [
  { value: "c1", label: "A agendar" },
  { value: "c3", label: "Coletado" },
];

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

function render(
  visibleCardCount: number,
  onDelete: (id: string, moveTo?: string) => Promise<DeleteColumnResult>,
) {
  const onClose = mock.fn();
  const view = renderIntoDocument(
    <KanbanDeleteColumnDialog
      column={COLUMN}
      visibleCardCount={visibleCardCount}
      otherColumns={OTHERS}
      onDelete={onDelete}
      onClose={onClose}
    />,
  );
  cleanup = view.unmount;
  // O AlertDialog vai para um portal no `body`.
  return { screen: within(document.body), onClose };
}

async function clickDelete(screen: ReturnType<typeof within>) {
  await act(async () => {
    screen.getByRole("button", { name: "Excluir" }).click();
  });
}

describe("KanbanDeleteColumnDialog", () => {
  it("coluna vazia no quadro, mas com cards no banco: passa a pedir o destino", async () => {
    // Bug de produção: o board não desenhava os cards, a janela não pedia
    // destino e o servidor recusava sem saída para o usuário.
    const onDelete = mock.fn(
      async (): Promise<DeleteColumnResult> => ({
        ok: false,
        code: "needs_destination",
        cardCount: 9,
        error: "Essa coluna tem cards.",
      }),
    );
    const { screen, onClose } = render(0, onDelete);
    assert.equal(screen.queryByRole("combobox", { name: "Mover cards para" }), null);

    await clickDelete(screen);

    assert.deepEqual(onDelete.mock.calls[0].arguments, ["c2", undefined]);
    assert.ok(screen.getByText(/9 cards que não aparecem no quadro/));
    assert.ok(screen.getByRole("combobox", { name: "Mover cards para" }));
    assert.equal(screen.getByRole("button", { name: "Excluir" }).hasAttribute("disabled"), true);
    assert.equal(screen.queryByText("Essa coluna tem cards."), null);
    assert.equal(onClose.mock.callCount(), 0);
  });

  it("coluna vazia de verdade: exclui e fecha", async () => {
    const onDelete = mock.fn(async (): Promise<DeleteColumnResult> => ({ ok: true, relocated: [] }));
    const { screen, onClose } = render(0, onDelete);

    await clickDelete(screen);

    assert.equal(onDelete.mock.callCount(), 1);
    assert.equal(onClose.mock.callCount(), 1);
  });

  it("outro erro do servidor aparece como mensagem, sem pedir destino", async () => {
    const onDelete = mock.fn(
      async (): Promise<DeleteColumnResult> => ({
        ok: false,
        code: "locked",
        error: "Essa coluna não pode ser excluída — só renomeada.",
      }),
    );
    const { screen, onClose } = render(0, onDelete);

    await clickDelete(screen);

    assert.ok(screen.getByText("Essa coluna não pode ser excluída — só renomeada."));
    assert.equal(screen.queryByRole("combobox", { name: "Mover cards para" }), null);
    assert.equal(onClose.mock.callCount(), 0);
  });

  it("com cards visíveis, pede o destino antes de excluir", () => {
    const onDelete = mock.fn(async (): Promise<DeleteColumnResult> => ({ ok: true, relocated: [] }));
    const { screen } = render(2, onDelete);

    assert.ok(screen.getByText(/Essa coluna tem 2 cards\. Escolha/));
    assert.ok(screen.getByRole("combobox", { name: "Mover cards para" }));
    assert.equal(screen.getByRole("button", { name: "Excluir" }).hasAttribute("disabled"), true);
  });
});
