import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { useState } from "react";
import { fireEvent, within } from "@testing-library/dom";
import { act, renderIntoDocument } from "@/test-setup/render";
import { QuickNotes, type QuickNote } from "@/components/shared/QuickNotes";

const NOTES: QuickNote[] = [
  { id: "a", text: "Coleta 12/12 às 9h" },
  { id: "b", text: "Falta etiqueta do kit" },
];

/** O componente é controlado: o rascunho mora em quem usa. */
function Harness({
  onAdd,
  onRemove,
  adding = false,
}: {
  onAdd: (draft: string) => void;
  onRemove: (id: string) => void;
  adding?: boolean;
}) {
  const [draft, setDraft] = useState("");
  return (
    <QuickNotes
      notes={NOTES}
      draft={draft}
      onDraftChange={setDraft}
      onAdd={() => onAdd(draft)}
      onRemove={onRemove}
      adding={adding}
      variant="sticky"
    />
  );
}

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

function render(props: Parameters<typeof Harness>[0]) {
  const view = renderIntoDocument(<Harness {...props} />);
  cleanup = view.unmount;
  return within(view.container);
}

function type(field: HTMLElement, value: string) {
  act(() => {
    fireEvent.change(field, { target: { value } });
  });
}

describe("QuickNotes", () => {
  it("mostra as notas e apaga a escolhida pelo X", () => {
    const onRemove = mock.fn();
    const screen = render({ onAdd: () => {}, onRemove });
    assert.ok(screen.getByText("Coleta 12/12 às 9h"));
    act(() => {
      screen.getByRole("button", { name: 'Apagar nota "Falta etiqueta do kit"' }).click();
    });
    assert.deepEqual(onRemove.mock.calls[0].arguments, ["b"]);
  });

  it("só deixa adicionar com texto e adiciona pelo botão", () => {
    const onAdd = mock.fn();
    const screen = render({ onAdd, onRemove: () => {} });
    const button = screen.getByRole("button", { name: "Adicionar" }) as HTMLButtonElement;
    assert.equal(button.disabled, true);

    type(screen.getByRole("textbox", { name: "Nova nota" }), "   ");
    assert.equal(button.disabled, true);

    type(screen.getByRole("textbox", { name: "Nova nota" }), "Separar o kit 3");
    assert.equal(button.disabled, false);
    act(() => {
      button.click();
    });
    assert.deepEqual(onAdd.mock.calls[0].arguments, ["Separar o kit 3"]);
  });

  it("adiciona com Cmd/Ctrl+Enter", () => {
    const onAdd = mock.fn();
    const screen = render({ onAdd, onRemove: () => {} });
    const field = screen.getByRole("textbox", { name: "Nova nota" });
    type(field, "Ligar pro fornecedor");
    act(() => {
      fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
    });
    assert.equal(onAdd.mock.callCount(), 1);
  });

  it("trava o botão e o atalho enquanto salva", () => {
    const onAdd = mock.fn();
    const screen = render({ onAdd, onRemove: () => {}, adding: true });
    const field = screen.getByRole("textbox", { name: "Nova nota" });
    type(field, "Nota");
    const button = screen.getByRole("button", { name: "Adicionando…" }) as HTMLButtonElement;
    assert.equal(button.disabled, true);
    act(() => {
      fireEvent.keyDown(field, { key: "Enter", metaKey: true });
    });
    assert.equal(onAdd.mock.callCount(), 0);
  });
});
