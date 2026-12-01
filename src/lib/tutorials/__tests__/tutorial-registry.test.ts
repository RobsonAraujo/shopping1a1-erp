import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isTutorialKey,
  shouldAutoStart,
  stepTargets,
  TUTORIAL_KEYS,
  TUTORIALS,
  tutorialLink,
} from "../tutorial-registry";
import { unknownTutorialTokens } from "../tutorial-text";

describe("shouldAutoStart", () => {
  it("starts when the login never saw the tutorial", () => {
    assert.equal(shouldAutoStart({ version: 1 }, null), true);
  });

  it("starts again after a big change bumps the version", () => {
    assert.equal(shouldAutoStart({ version: 2 }, 1), true);
  });

  it("does not start once this version was seen", () => {
    assert.equal(shouldAutoStart({ version: 2 }, 2), false);
  });
});

describe("tutorial links and keys", () => {
  it("builds the link that opens the tour for someone else on the same login", () => {
    assert.equal(
      tutorialLink("https://app.maipo.com.br", "/dashboard/inventory", "estoque-posicao"),
      "https://app.maipo.com.br/dashboard/inventory?tour=estoque-posicao",
    );
  });

  it("knows only the registered keys", () => {
    assert.equal(isTutorialKey("estoque-posicao"), true);
    assert.equal(isTutorialKey("toString"), false);
    assert.deepEqual([...TUTORIAL_KEYS].sort(), Object.keys(TUTORIALS).sort());
  });

  it("normalizes the targets of a step", () => {
    assert.deepEqual(stepTargets({}), []);
    assert.deepEqual(stepTargets({ target: "a" }), ["a"]);
    assert.deepEqual(stepTargets({ target: ["a", "b"] }), ["a", "b"]);
  });
});

describe("tutorial content", () => {
  for (const [key, tutorial] of Object.entries(TUTORIALS)) {
    it(`${key} is complete and consistent`, () => {
      assert.equal(tutorial.key, key);
      assert.ok(Number.isInteger(tutorial.version) && tutorial.version >= 1);
      assert.ok(tutorial.steps.length >= 3);
      assert.ok(tutorial.replayHint.trim().length > 0);
      assert.deepEqual(unknownTutorialTokens(tutorial.replayHint), []);
      for (const step of tutorial.steps) {
        assert.ok(step.title.trim().length > 0, `${key}: passo sem título`);
        assert.ok(step.body.length > 0 && step.body.every((p) => p.trim().length > 0), `${key}: ${step.title} sem texto`);
        const texts = [...step.body, step.example ?? "", step.rule ?? ""];
        assert.deepEqual(texts.flatMap(unknownTutorialTokens), [], `${key}: ${step.title} com ícone desconhecido`);
        for (const target of stepTargets(step)) {
          assert.match(target, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${key}: âncora fora do padrão: ${target}`);
        }
      }
      // Boas-vindas e encerramento ficam no centro.
      assert.equal(stepTargets(tutorial.steps[0]).length, 0);
      assert.equal(stepTargets(tutorial.steps[tutorial.steps.length - 1]).length, 0);
    });
  }
});
