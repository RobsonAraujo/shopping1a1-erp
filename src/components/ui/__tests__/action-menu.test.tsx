import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { screen, within } from "@testing-library/dom";
import { act, renderIntoDocument, waitFor } from "@/test-setup/render";
import { Button } from "../button";
import { ActionMenu, ActionMenuItem, ActionMenuSeparator } from "../action-menu";

function click(element: Element) {
  act(() => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

function Menu({ onSync, onRemove }: { onSync: () => void; onRemove: () => void }) {
  return (
    <ActionMenu trigger={<Button aria-label="Mais ações de SKU-1">⋯</Button>}>
      <ActionMenuItem
        label="Sincronizar SKU"
        description="Lê de novo o SKU deste anúncio."
        onSelect={onSync}
      />
      <ActionMenuSeparator />
      <ActionMenuItem label="Remover cadastro…" destructive onSelect={onRemove} />
      <ActionMenuItem label="Desabilitada" disabled onSelect={() => {}} />
    </ActionMenu>
  );
}

describe("ActionMenu", () => {
  it("opens from the trigger, runs the picked action and closes", async () => {
    let synced = 0;
    const { container, unmount } = renderIntoDocument(
      <Menu onSync={() => (synced += 1)} onRemove={() => {}} />,
    );
    assert.equal(screen.queryByRole("button", { name: /Sincronizar SKU/ }), null);

    click(within(container).getByRole("button", { name: "Mais ações de SKU-1" }));
    await waitFor(() => {
      assert.ok(screen.getByRole("button", { name: /Sincronizar SKU/ }));
    });
    // A descrição faz parte do nome: o leitor de tela ouve o que a ação faz.
    assert.match(
      screen.getByRole("button", { name: /Sincronizar SKU/ }).textContent ?? "",
      /Lê de novo o SKU/,
    );

    click(screen.getByRole("button", { name: /Sincronizar SKU/ }));
    assert.equal(synced, 1);
    await waitFor(() => {
      assert.equal(screen.queryByRole("button", { name: /Sincronizar SKU/ }), null);
    });
    unmount();
  });

  it("shows a disabled item as disabled", async () => {
    const { container, unmount } = renderIntoDocument(
      <Menu onSync={() => {}} onRemove={() => {}} />,
    );
    click(within(container).getByRole("button", { name: "Mais ações de SKU-1" }));
    await waitFor(() => {
      assert.ok(screen.getByRole("button", { name: "Desabilitada" }));
    });
    assert.equal(
      (screen.getByRole("button", { name: "Desabilitada" }) as HTMLButtonElement).disabled,
      true,
    );
    unmount();
  });

  /**
   * Regressão: o item herdava a altura fixa do Button (`sm:h-10`) e, no
   * desktop, nome + descrição vazavam por cima do item de baixo. O jsdom não
   * mede layout: o que dá para afirmar é que nenhuma altura fixa sobrou.
   */
  it("lets an item grow with its description at every screen size", async () => {
    const { container, unmount } = renderIntoDocument(
      <Menu onSync={() => {}} onRemove={() => {}} />,
    );
    click(within(container).getByRole("button", { name: "Mais ações de SKU-1" }));
    await waitFor(() => {
      assert.ok(screen.getByRole("button", { name: /Sincronizar SKU/ }));
    });
    const item = screen.getByRole("button", { name: /Sincronizar SKU/ });
    assert.doesNotMatch(item.className, /(^|\s)(sm:)?h-(9|10|11)(\s|$)/);
    unmount();
  });
});
