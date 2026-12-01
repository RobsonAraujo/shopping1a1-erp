import assert from "node:assert/strict";
import { afterEach, before, describe, it, mock } from "node:test";
import { within } from "@testing-library/dom";
import type { KanbanFullscreenFrame as FrameComponent } from "@/components/kanban/KanbanFullscreenFrame";
import { act, renderIntoDocument } from "@/test-setup/render";

// O frame usa o router (Voltar) e a barra do menu lê a rota atual.
void mock.module("next/navigation", {
  namedExports: {
    useRouter: () => ({ back() {}, push() {}, prefetch() {}, replace() {}, refresh() {} }),
    usePathname: () => "/dashboard/operacoes-full",
  },
});

let KanbanFullscreenFrame: typeof FrameComponent;
before(async () => {
  ({ KanbanFullscreenFrame } = await import("@/components/kanban/KanbanFullscreenFrame"));
});

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
  window.localStorage.clear();
});

function render() {
  const view = renderIntoDocument(
    <KanbanFullscreenFrame
      title="Envio Full"
      count={2}
      notes={{ kind: "full", initialNotes: [{ id: "n1", text: "Coleta 12/12 às 9h" }] }}
    >
      <p>quadro</p>
    </KanbanFullscreenFrame>,
  );
  cleanup = view.unmount;
  return within(view.container);
}

describe("KanbanFullscreenFrame", () => {
  it("traz o menu principal na barra do quadro", () => {
    const screen = render();
    const nav = within(screen.getByRole("navigation", { name: "Principal" }));
    assert.ok(nav.getByRole("link", { name: /Início/ }));
    for (const area of ["Operação", "Análises", "Financeiro"]) {
      assert.ok(nav.getByRole("button", { name: area }));
    }
    assert.ok(screen.getByRole("button", { name: "Voltar" }));
    // O "Início" mora na barra agora; o botão de casinha saiu.
    assert.equal(screen.queryByRole("button", { name: "Ir para o início" }), null);
  });

  it("abre as notas numa gaveta por cima do quadro e fecha pelo X", () => {
    const screen = render();
    // A gaveta vai para um portal no `body`, fora do quadro.
    const page = within(document.body);
    assert.equal(page.queryByRole("dialog", { name: "Notas do quadro" }), null);

    act(() => {
      screen.getByRole("button", { name: /Notas/ }).click();
    });
    const drawer = within(page.getByRole("dialog", { name: "Notas do quadro" }));
    assert.ok(drawer.getByText("Coleta 12/12 às 9h"));
    assert.ok(drawer.getByText("Toda a equipe vê estas notas neste quadro."));

    act(() => {
      drawer.getByRole("button", { name: "Fechar notas" }).click();
    });
    assert.equal(page.queryByRole("dialog", { name: "Notas do quadro" }), null);
  });
});
