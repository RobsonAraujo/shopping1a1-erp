import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { actionFigures, actionKeyFigure } from "@/lib/rotina/view/action-figures";
import { buildRotinaView } from "@/lib/rotina/view/view";
import type { RotinaRuleKey } from "@/lib/rotina/rules/rule-registry";
import {
  NOW,
  TZ,
  catalogLive,
  listing,
  settings,
  winningWithRoom,
} from "@/lib/rotina/__tests__/fixtures";

function viewWith(
  health: Parameters<typeof listing>[0][],
  live = [] as ReturnType<typeof catalogLive>[],
) {
  return buildRotinaView({
    now: NOW,
    timeZone: TZ,
    settings: settings(),
    health: health.map((overrides) => listing(overrides)),
    catalogLive: live,
    targets: new Map(),
    states: [],
    lastRun: null,
    lastCompleteRunAt: "2026-11-10T09:00:00.000Z",
  });
}

function actionOf(view: ReturnType<typeof viewWith>, rule: RotinaRuleKey) {
  const action = view.actions.find((candidate) => candidate.rule === rule);
  assert.ok(action, `falta a tarefa ${rule}`);
  return action;
}

/** `Intl` usa espaço não separável depois do "R$". */
function plain(value: string | null): string | null {
  return value === null ? null : value.replace(/[\u00a0\u202f]/g, " ");
}

function figureMap(figures: ReturnType<typeof actionFigures>) {
  return Object.fromEntries(
    figures.map((figure) => [figure.key, plain(`${figure.value}${figure.hint ? ` | ${figure.hint}` : ""}`)]),
  );
}

describe("actionKeyFigure", () => {
  it("says the price to raise to when the margin is below the minimum", () => {
    const view = viewWith([
      { mlItemId: "OWN1", marginPercent: 4, marginAfterAdsPercent: 1, salePrice: 100, floorAfterAdsPrice: 110, floorMcPrice: 105 },
    ]);
    assert.equal(plain(actionKeyFigure(actionOf(view, "margin_below_min"))), "Suba para R$ 110,00");
  });

  it("says the price to win in a losing catalog", () => {
    const view = viewWith(
      [{ mlItemId: "CAT1", catalogListing: true, floorAfterAdsPrice: 91.2, floorMcPrice: 88.7 }],
      [catalogLive({ mlItemId: "CAT1", priceToWin: 94.9 })],
    );
    assert.equal(plain(actionKeyFigure(actionOf(view, "catalog_losing"))), "Para ganhar: R$ 94,90");
  });

  it("says how far the price can go up in a catalog with room", () => {
    const view = viewWith([], [winningWithRoom({ mlItemId: "CAT5", title: "Cabo USB (catálogo)" })]);
    assert.equal(
      plain(actionKeyFigure(actionOf(view, "catalog_raise_price"))),
      "Ganhar sozinho até ~R$ 43,65",
    );
  });

  it("says the max promo discount for a listing without promotion", () => {
    const view = viewWith([
      { mlItemId: "OWN2", hasPromotion: false, regularPrice: null, salePrice: 129.9, floorAfterAdsPrice: 104.5, floorMcPrice: 99.8 },
    ]);
    assert.equal(actionKeyFigure(actionOf(view, "promo_missing")), "Desconto até 19%");
  });

  it("has no target for tasks without a number to reach", () => {
    const view = viewWith([{ mlItemId: "OWN3", tacosPercent: 30, adsCost: 50, adsStatus: "active" }]);
    assert.equal(actionKeyFigure(actionOf(view, "tacos_above")), null);
  });
});

describe("actionFigures", () => {
  it("leaves out the margin the Ajustar margem headline already says", () => {
    const view = viewWith([
      { mlItemId: "OWN1", marginPercent: 4, marginAfterAdsPercent: 1, salePrice: 100, pmaPrice: 95, tacosPercent: 3, adsStatus: "active" },
    ]);
    const figures = figureMap(actionFigures(actionOf(view, "margin_below_min")));
    assert.deepEqual(Object.keys(figures), ["price", "mc", "tacos", "pma"]);
    assert.equal(figures.price, "R$ 100,00");
    assert.equal(figures.tacos, "3% | meta 10%");
    assert.equal(figures.pma, "R$ 95,00");
  });

  it("shows the after-ADS margin when the headline fell back to MC", () => {
    const view = viewWith([
      { mlItemId: "OWN1", adsAvailable: false, tacosPercent: null, adsStatus: null, marginPercent: 1, marginAfterAdsPercent: null },
    ]);
    const figures = figureMap(actionFigures(actionOf(view, "margin_below_min")));
    assert.equal(figures.mc, undefined);
    assert.equal(figures.tacos, "indisponível");
  });

  it("says when the listing has no ADS, or spent without selling", () => {
    const noAds = viewWith([
      { mlItemId: "OWN1", marginPercent: 4, marginAfterAdsPercent: 1, tacosPercent: 0, adsCost: 0, adsStatus: "idle" },
    ]);
    assert.equal(figureMap(actionFigures(actionOf(noAds, "margin_below_min"))).tacos, "sem ADS");

    const spent = viewWith([
      { mlItemId: "OWN1", tacosPercent: null, adsCost: 21, adsStatus: "active", marginAfterAdsPercent: null, marginPercent: 1 },
    ]);
    const figure = actionFigures(actionOf(spent, "margin_below_min")).find((item) => item.key === "tacos");
    assert.equal(plain(`${figure?.value} | ${figure?.hint}`), "— | R$ 21,00 gastos sem venda");
    assert.equal(figure?.warn, true);
  });

  it("leaves the TACOS out of Revisar ADS and shows the spend instead", () => {
    const view = viewWith([
      { mlItemId: "OWN3", tacosPercent: 30, adsCost: 50, adsStatus: "active", marginAfterAdsPercent: 2 },
    ]);
    const figures = figureMap(actionFigures(actionOf(view, "tacos_above")));
    assert.equal(figures.tacos, undefined);
    assert.equal(figures.adsCost, "R$ 50,00");
    assert.equal(figures.afterAds, "2%");
  });

  it("flags a TACOS above the target", () => {
    const view = viewWith(
      [{ mlItemId: "CAT1", catalogListing: true, tacosPercent: 12, adsStatus: "active" }],
      [catalogLive({ mlItemId: "CAT1", priceToWin: 94.9 })],
    );
    const tacos = actionFigures(actionOf(view, "catalog_losing")).find((item) => item.key === "tacos");
    assert.equal(tacos?.warn, true);
  });

  it("leaves the price and the PMA out of Subir para o PMA", () => {
    const view = viewWith([{ mlItemId: "OWN4", salePrice: 80, pmaPrice: 95 }]);
    const figures = figureMap(actionFigures(actionOf(view, "below_pma")));
    assert.equal(figures.price, undefined);
    assert.equal(figures.pma, undefined);
  });
});

describe("Sem venda recente: números do anúncio parado", () => {
  function staleOf(view: ReturnType<typeof viewWith>, mlItemId: string) {
    const action = view.staleSalesActions.find((candidate) => candidate.listing.mlItemId === mlItemId);
    assert.ok(action, `falta o card parado de ${mlItemId}`);
    return action;
  }

  it("says how low the price can go when the minimum is below today's price", () => {
    const view = viewWith([{ mlItemId: "OWN1", salePrice: 100, floorAfterAdsPrice: 84, floorMcPrice: 80 }]);
    assert.equal(plain(actionKeyFigure(staleOf(view, "OWN1"))), "Dá para baixar até R$ 84,00");
  });

  it("has no target when the minimum is at or above today's price", () => {
    const view = viewWith([{ mlItemId: "OWN1", salePrice: 100, floorAfterAdsPrice: 104, floorMcPrice: 101 }]);
    assert.equal(actionKeyFigure(staleOf(view, "OWN1")), null);
  });

  it("shows the ADS status with the spend, the TACOS and the margins", () => {
    const view = viewWith([
      { mlItemId: "OWN1", adsStatus: "active", adsCost: 21, tacosPercent: 3, pmaPrice: 90 },
    ]);
    const figures = figureMap(actionFigures(staleOf(view, "OWN1")));
    assert.deepEqual(Object.keys(figures), ["price", "mc", "afterAds", "ads", "tacos", "pma"]);
    assert.equal(figures.ads, "ADS ativo | R$ 21,00 em 7 dias");
    assert.equal(figures.tacos, "3% | meta 10%");
  });

  it("says the listing is out of ADS, without a TACOS cell", () => {
    const view = viewWith([{ mlItemId: "OWN1", adsStatus: null, adsCost: 0, tacosPercent: 0 }]);
    const figures = figureMap(actionFigures(staleOf(view, "OWN1")));
    assert.equal(figures.ads, "Fora do ADS");
    assert.equal(figures.tacos, undefined);
  });

  it("says when ADS is paused or Product Ads did not answer", () => {
    const paused = viewWith([{ mlItemId: "OWN1", adsStatus: "paused", adsCost: 0, tacosPercent: 0 }]);
    assert.equal(figureMap(actionFigures(staleOf(paused, "OWN1"))).ads, "ADS pausado");

    const unread = viewWith([{ mlItemId: "OWN1", adsAvailable: false, adsStatus: null, tacosPercent: null }]);
    assert.equal(figureMap(actionFigures(staleOf(unread, "OWN1"))).ads, "Não respondeu");
  });

  it("shows ADS spent without selling once, in amber, in the TACOS cell", () => {
    const view = viewWith([
      { mlItemId: "OWN1", adsStatus: "active", adsCost: 21, tacosPercent: null, marginAfterAdsPercent: null },
    ]);
    const figures = actionFigures(staleOf(view, "OWN1"));
    const ads = figures.find((item) => item.key === "ads");
    const tacos = figures.find((item) => item.key === "tacos");
    assert.equal(ads?.value, "ADS ativo");
    assert.equal(ads?.hint, undefined);
    assert.equal(plain(`${tacos?.value} | ${tacos?.hint}`), "— | R$ 21,00 gastos sem venda");
    assert.equal(tacos?.warn, true);
  });
});
