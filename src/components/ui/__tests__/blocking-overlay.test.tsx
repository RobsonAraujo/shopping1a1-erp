import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderIntoDocument } from "@/test-setup/render";
import { BlockingOverlay, BlockingOverlayProgress } from "../blocking-overlay";

const overlay = () => document.body.querySelector<HTMLElement>('[role="alertdialog"]');

describe("BlockingOverlay", () => {
  it("bloqueia a tela num portal, rotulado pelo título e descrito pela mensagem", () => {
    const { container, unmount } = renderIntoDocument(
      <BlockingOverlay title="Sincronizando DRE" description="Lendo pedidos de novembro" />,
    );
    const dialog = overlay();
    assert.ok(dialog, "esperava o overlay no body");
    assert.equal(container.contains(dialog), false, "o overlay fica num portal, fora do container");
    assert.equal(dialog.getAttribute("aria-modal"), "true");
    assert.equal(dialog.getAttribute("aria-busy"), "true");

    const title = document.getElementById(dialog.getAttribute("aria-labelledby") ?? "");
    assert.equal(title?.textContent, "Sincronizando DRE");
    const description = document.getElementById(dialog.getAttribute("aria-describedby") ?? "");
    assert.equal(description?.textContent, "Lendo pedidos de novembro");
    unmount();
    assert.equal(overlay(), null, "some ao desmontar");
  });

  it("sem descrição, não aponta aria-describedby para um elemento inexistente", () => {
    const { unmount } = renderIntoDocument(<BlockingOverlay title="Salvando" />);
    assert.equal(overlay()?.hasAttribute("aria-describedby"), false);
    unmount();
  });

  it("mostra o conteúdo da coluna e o rodapé", () => {
    const { unmount } = renderIntoDocument(
      <BlockingOverlay title="Atualizando" footer={<button type="button">Parar</button>}>
        <p>Não feche esta aba.</p>
      </BlockingOverlay>,
    );
    const text = overlay()?.textContent ?? "";
    assert.match(text, /Não feche esta aba/);
    assert.ok(
      [...(overlay()?.querySelectorAll("button") ?? [])].some((b) => b.textContent === "Parar"),
    );
    unmount();
  });
});

describe("BlockingOverlayProgress", () => {
  it("expõe o andamento ao leitor de tela e mostra a contagem", () => {
    const { container, unmount } = renderIntoDocument(
      <BlockingOverlayProgress percent={42} label="42 de 100 anúncios" />,
    );
    const bar = container.querySelector('[role="progressbar"]');
    assert.equal(bar?.getAttribute("aria-valuenow"), "42");
    assert.equal(bar?.getAttribute("aria-valuemax"), "100");
    assert.match(container.textContent ?? "", /42 de 100 anúncios/);
    unmount();
  });

  it("limita a barra entre 0% e 100%", () => {
    const { container, unmount } = renderIntoDocument(<BlockingOverlayProgress percent={130} />);
    const fill = container.querySelector<HTMLElement>('[style*="width"]');
    assert.equal(fill?.style.width, "100%");
    unmount();
  });
});
