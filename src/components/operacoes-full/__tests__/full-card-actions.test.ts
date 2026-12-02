import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { fullCardActions } from "@/components/operacoes-full/full-card-actions";
import type { OperationsBoardCard } from "@/lib/compras/board/replenishment-cycle-data";

function card(isRegistered: boolean): OperationsBoardCard {
  return { mlItemId: "MLB1", isRegistered } as OperationsBoardCard;
}

describe("fullCardActions", () => {
  it("com cadastro, oferece desativar o produto do card", () => {
    const onDeactivate = mock.fn();
    const onRegister = mock.fn();
    const target = card(true);
    const actions = fullCardActions(target, { onDeactivate, onRegister });

    assert.deepEqual(
      actions.map((action) => action.label),
      ["Desativar produto"],
    );
    assert.equal(actions[0].destructive, true);
    actions[0].onSelect();
    assert.equal(onDeactivate.mock.callCount(), 1);
    assert.equal(onDeactivate.mock.calls[0].arguments[0], target);
    assert.equal(onRegister.mock.callCount(), 0);
  });

  it("sem cadastro, oferece cadastrar e não desativar", () => {
    // Desativar um anúncio sem cadastro falhava depois da confirmação
    // ("Esse anúncio não tem cadastro em Produtos").
    const onDeactivate = mock.fn();
    const onRegister = mock.fn();
    const actions = fullCardActions(card(false), { onDeactivate, onRegister });

    assert.deepEqual(
      actions.map((action) => action.label),
      ["Cadastrar produto"],
    );
    actions[0].onSelect();
    assert.equal(onRegister.mock.callCount(), 1);
    assert.equal(onDeactivate.mock.callCount(), 0);
  });
});
