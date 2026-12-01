import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { within } from "@testing-library/dom";
import { TutorialTour } from "@/components/tutorials/TutorialTour";
import type { TutorialDefinition, TutorialResult } from "@/lib/tutorials/tutorial-types";
import { act, renderIntoDocument, waitFor } from "@/test-setup/render";

const tutorial: TutorialDefinition = {
  key: "estoque-posicao",
  version: 1,
  path: "/dashboard/inventory",
  title: "Tour de teste",
  replayHint: "Para rever, use o ? ao lado do título.",
  steps: [
    { title: "Bem-vindo", body: ["Primeiro passo. Rever no {ajuda} ao lado do título."] },
    {
      section: "Os números",
      // Âncora que não existe na tela: o passo aparece no centro, sem quebrar.
      target: "nao-existe",
      title: "Total no galpão",
      body: ["Tudo que está com você."],
      example: "30 = 10 no depósito + 20 não separados.",
      rule: "Ninguém digita: é conta.",
    },
    { title: "Pronto!", body: ["Fim do tour."] },
  ],
};

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

function render() {
  const onClose = mock.fn((result: TutorialResult) => result);
  const view = renderIntoDocument(<TutorialTour tutorial={tutorial} onClose={onClose} />);
  cleanup = view.unmount;
  // O tour vai para um portal no `body`.
  return { screen: within(document.body), onClose };
}

function click(button: HTMLElement) {
  act(() => {
    button.click();
  });
}

function press(key: string) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key }));
  });
}

describe("TutorialTour", () => {
  it("shows each step as a dialog and walks forward and back", () => {
    const { screen } = render();
    assert.ok(screen.getByRole("dialog", { name: "Bem-vindo" }));
    assert.ok(screen.getByText("Passo 1 de 3"));
    // O "?" aparece como o ícone de verdade, não como texto.
    assert.ok(screen.getByRole("img", { name: "ícone de ajuda" }));

    click(screen.getByRole("button", { name: "Começar" }));
    assert.ok(screen.getByRole("dialog", { name: "Total no galpão" }));
    assert.ok(screen.getByText("Os números"));
    assert.ok(screen.getByText("30 = 10 no depósito + 20 não separados."));
    assert.ok(screen.getByText("Ninguém digita: é conta."));

    click(screen.getByRole("button", { name: "Voltar" }));
    assert.ok(screen.getByRole("dialog", { name: "Bem-vindo" }));
  });

  it("asks at the end whether the tour may disappear; Pode sumir completes it", () => {
    const { screen, onClose } = render();
    click(screen.getByRole("button", { name: "Começar" }));
    click(screen.getByRole("button", { name: "Próximo" }));
    click(screen.getByRole("button", { name: "Concluir" }));
    assert.ok(screen.getByRole("dialog", { name: "Tour concluído" }));
    assert.ok(screen.getByText(/Mais alguém da sua equipe usa este login/));
    assert.ok(screen.getByText("Para rever, use o ? ao lado do título."));

    click(screen.getByRole("button", { name: "Pode sumir" }));
    assert.deepEqual(onClose.mock.calls.map((c) => c.arguments[0]), ["completed"]);
  });

  it("skipping then Pode sumir records skipped", () => {
    const { screen, onClose } = render();
    click(screen.getByRole("button", { name: "Começar" }));
    click(screen.getByRole("button", { name: "Pular tour" }));
    assert.ok(screen.getByRole("dialog", { name: "Tour pausado" }));
    click(screen.getByRole("button", { name: "Pode sumir" }));
    assert.deepEqual(onClose.mock.calls.map((c) => c.arguments[0]), ["skipped"]);
  });

  it("Mostrar de novo na próxima vez postpones without recording", () => {
    const { screen, onClose } = render();
    click(screen.getByRole("button", { name: "Agora não" }));
    click(screen.getByRole("button", { name: "Mostrar de novo na próxima vez" }));
    assert.deepEqual(onClose.mock.calls.map((c) => c.arguments[0]), ["postponed"]);
  });

  it("Esc skips to the closing card, and Esc there postpones", () => {
    const { screen, onClose } = render();
    press("ArrowRight");
    assert.ok(screen.getByRole("dialog", { name: "Total no galpão" }));
    press("Escape");
    assert.ok(screen.getByRole("dialog", { name: "Tour pausado" }));
    press("Escape");
    assert.deepEqual(onClose.mock.calls.map((c) => c.arguments[0]), ["postponed"]);
  });

  it("copies the link that opens the tour for someone else on the same login", async () => {
    const writeText = mock.fn(async (text: string) => text);
    Object.defineProperty(window.navigator, "clipboard", { value: { writeText }, configurable: true });
    const { screen } = render();
    click(screen.getByRole("button", { name: "Agora não" }));
    click(screen.getByRole("button", { name: /Copiar link do tutorial/ }));
    await waitFor(() => assert.equal(writeText.mock.callCount(), 1));
    assert.equal(writeText.mock.calls[0].arguments[0], "http://localhost/?tour=estoque-posicao");
  });

  it("shows the link to copy by hand when the clipboard is not available", async () => {
    Object.defineProperty(window.navigator, "clipboard", {
      value: { writeText: async () => Promise.reject(new Error("blocked")) },
      configurable: true,
    });
    const { screen } = render();
    click(screen.getByRole("button", { name: "Agora não" }));
    click(screen.getByRole("button", { name: /Copiar link do tutorial/ }));
    await waitFor(() => {
      const input = screen.getByRole("textbox", { name: "Link do tutorial" }) as HTMLInputElement;
      assert.equal(input.value, "http://localhost/?tour=estoque-posicao");
    });
  });
});
