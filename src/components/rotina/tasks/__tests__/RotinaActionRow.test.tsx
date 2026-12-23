import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { within } from "@testing-library/dom";
import { act, renderIntoDocument, waitFor } from "@/test-setup/render";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  RotinaActionRow,
  type RotinaActionHandlers,
} from "@/components/rotina/tasks/RotinaActionRow";
import { formatPercent } from "@/lib/rotina/format";
import { simulateMarginAtPrice } from "@/lib/rotina/simulator/simulate-margin";
import { buildRotinaView } from "@/lib/rotina/view/view";
import {
  NOW,
  TZ,
  catalogLive,
  listing,
  settings,
} from "@/lib/rotina/__tests__/fixtures";

function viewWith(health: Parameters<typeof listing>[0][], live = [] as ReturnType<typeof catalogLive>[]) {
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

function handlers(overrides: Partial<RotinaActionHandlers> = {}): RotinaActionHandlers {
  return {
    busy: false,
    onDone: () => {},
    onSnooze: () => {},
    onDismiss: () => {},
    onRecalculate: () => {},
    onSaveTarget: async () => true,
    ...overrides,
  };
}

function render(action: ReturnType<typeof viewWith>["actions"][number], h = handlers()) {
  return renderIntoDocument(
    <TooltipProvider>
      <ul>
        <RotinaActionRow action={action} handlers={h} timeZone={TZ} />
      </ul>
    </TooltipProvider>,
  );
}

/** Abre a linha ("Detalhes"): números, mínimo, simulador. */
function openDetails(container: HTMLElement) {
  const button = [...container.querySelectorAll("button")].find(
    (candidate) => candidate.textContent?.trim() === "Detalhes",
  );
  assert.ok(button, "falta o botão Detalhes");
  act(() => {
    button.click();
  });
}

function findButton(container: HTMLElement, label: string) {
  return [...container.querySelectorAll("button")].find((button) =>
    button.textContent?.includes(label),
  );
}

/** `Intl` usa espaço não separável depois do "R$". */
function text(container: HTMLElement): string {
  return (container.textContent ?? "").replace(/ /g, " ");
}

/** O ADS de hoje que a rota `/api/rotina/simulate/ads` devolve. */
function todayAds(overrides: Record<string, unknown> = {}) {
  return {
    basis: "today",
    from: "2026-11-10",
    to: "2026-11-10",
    available: true,
    tacosPercent: 9,
    adsCost: 18,
    adsUnitsSold: 2,
    status: "active",
    ...overrides,
  };
}

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
  mock.restoreAll();
});

describe("RotinaActionRow", () => {
  it("shows the floor, both minimums and the max promo discount", () => {
    const view = viewWith([
      {
        mlItemId: "OWN1",
        imageUrl: null,
        hasPromotion: false,
        regularPrice: null,
        salePrice: 129.9,
        floorAfterAdsPrice: 104.5,
        floorMcPrice: 99.8,
      },
    ]);
    const action = view.actions.find((candidate) => candidate.rule === "promo_missing")!;
    const rendered = render(action);
    cleanup = rendered.unmount;
    assert.match(text(rendered.container), /Sem promoção ativa/);
    // Fechada, a linha já diz o alvo.
    assert.match(text(rendered.container), /→ Desconto até 19%/);
    openDetails(rendered.container);
    const floor = rendered.container.querySelector('[aria-label="Até onde dá para ir"]') as HTMLElement;
    assert.ok(floor);
    const content = text(floor);

    assert.match(content, /Mínimo para 2% após ADS\s*R\$ 104,50/);
    // O após ADS é o próprio mínimo: não sai de novo.
    assert.doesNotMatch(content, /Após ADS/);
    assert.match(content, /Pela MC\s*R\$ 99,80/);
    assert.match(content, /Desconto máx\.\s*19%\s*sobre R\$ 129,90/);
    // Aberta, o alvo não se repete na linha.
    assert.doesNotMatch(text(rendered.container), /→ Desconto até/);
  });

  it("warns about the price band where shipping makes the margin fall", () => {
    const view = viewWith([
      {
        mlItemId: "OWN2",
        imageUrl: null,
        hasPromotion: false,
        regularPrice: 99,
        salePrice: 99,
        floorAfterAdsPrice: 54.8,
        floorMcPrice: 52.1,
        floorBands: [{ from: 79, to: 82.19 }],
      },
    ]);
    const action = view.actions.find((candidate) => candidate.rule === "promo_missing")!;
    const rendered = render(action);
    cleanup = rendered.unmount;
    openDetails(rendered.container);
    assert.match(text(rendered.container), /Evite R\$ 79,00 a R\$ 82,19/);
  });

  it("shows the catalog verdict and marks the action done", () => {
    const view = viewWith(
      [
        {
          mlItemId: "CAT1",
          imageUrl: null,
          catalogListing: true,
          floorAfterAdsPrice: 91.2,
          floorMcPrice: 88.7,
        },
      ],
      [catalogLive({ mlItemId: "CAT1", priceToWin: 94.9 })],
    );
    const action = view.actions.find((candidate) => candidate.rule === "catalog_losing")!;
    const onDone = mock.fn();
    const rendered = render(action, handlers({ onDone }));
    cleanup = rendered.unmount;

    const content = text(rendered.container);
    assert.match(content, /Perdendo no catálogo desde hoje às 10h05/);
    assert.match(content, /Dá para ganhar mantendo a margem mínima: sobra R\$ 3,70/);
    assert.match(content, /Novo/);

    const doneButton = [...rendered.container.querySelectorAll("button")].find(
      (button) => button.textContent?.includes("Feito"),
    );
    assert.ok(doneButton);
    act(() => {
      doneButton.click();
    });
    assert.equal(onDone.mock.callCount(), 1);
  });

  it("opens the ML screen where the task gets done and shows PMA and TACOS", () => {
    const view = viewWith(
      [
        {
          mlItemId: "CAT1",
          imageUrl: null,
          catalogListing: true,
          catalogProductId: "MLB27951053",
          floorAfterAdsPrice: 91.2,
          floorMcPrice: 88.7,
          pmaPrice: 89.9,
          tacosPercent: 5.2,
          adsStatus: "active",
        },
      ],
      [catalogLive({ mlItemId: "CAT1", priceToWin: 94.9 })],
    );
    const action = view.actions.find((candidate) => candidate.rule === "catalog_losing")!;
    const rendered = render(action);
    cleanup = rendered.unmount;
    openDetails(rendered.container);

    const links = Object.fromEntries(
      [...rendered.container.querySelectorAll("a")].map((link) => [
        link.textContent?.trim(),
        link.getAttribute("href"),
      ]),
    );
    assert.equal(
      links["Editar preço"],
      "https://www.mercadolivre.com.br/syi/core/modify?itemId=CAT1",
    );
    assert.equal(links["Ver concorrência"], "https://www.mercadolivre.com.br/p/MLB27951053/s");
    assert.equal(links["Abrir no ML"], undefined, "o botão genérico deu lugar ao da tarefa");

    const figures = rendered.container.querySelector('[aria-label="Números do anúncio"]') as HTMLElement;
    assert.ok(figures);
    const content = text(figures);
    assert.match(content, /PMA\s*R\$ 89,90/);
    // Meta de TACOS do fixture: 10%.
    assert.match(content, /TACOS 7 dias\s*5,2%\s*meta 10%/);
  });

  it("marks losing catalog in red and simulates the price to win", async () => {
    const view = viewWith(
      [
        {
          mlItemId: "CAT1",
          imageUrl: null,
          catalogListing: true,
          floorAfterAdsPrice: 91.2,
          floorMcPrice: 88.7,
        },
      ],
      [catalogLive({ mlItemId: "CAT1", priceToWin: 94.9 })],
    );
    const action = view.actions.find((candidate) => candidate.rule === "catalog_losing")!;
    const fetchMock = mock.method(globalThis, "fetch", async (input: unknown, init?: RequestInit) => {
      if (String(input).endsWith("/simulate/ads")) return Response.json(todayAds());
      const body = JSON.parse(String(init?.body)) as { prices: number[] };
      return Response.json({
        mlItemId: "CAT1",
        targetPercent: 2,
        inputsFrom: "refresh",
        inputsAt: "2026-11-10T09:00:00.000Z",
        feeRebate: null,
        blocked: null,
        results: [
          {
            price: body.prices[0],
            quoted: true,
            mlFeeAmount: 11.39,
            shippingCost: 20,
            marginPercent: 6.2,
            marginValue: 5.88,
            marginAfterAdsPercent: 3.2,
            marginAfterAdsValue: 3.04,
            decidingBasis: "afterAds",
            meetsTarget: true,
            lines: [],
          },
        ],
      });
    });

    const rendered = render(action);
    cleanup = rendered.unmount;
    const row = rendered.container.querySelector("li")!;
    assert.match(row.className, /border-l-rose-500/);
    assert.match(text(rendered.container), /Perdendo/);

    openDetails(rendered.container);
    const simulateButton = findButton(rendered.container, "Simular a");
    assert.ok(simulateButton);
    assert.match(text(simulateButton), /Simular a R\$ 94,90/);
    await act(async () => {
      simulateButton.click();
    });
    await waitFor(() => {
      assert.match(text(rendered.container), /A R\$ 94,90:\s*Após ADS\s*3,2%/);
    });
    assert.match(text(rendered.container), /dentro do mínimo de 2%/);
    const calls = fetchMock.mock.calls.map((call) => ({
      url: String(call.arguments[0]),
      body: JSON.parse(String(call.arguments[1]?.body)),
    }));
    // Fora de "Ajustar margem"/"Revisar ADS", o simular abre no TACOS de hoje.
    assert.deepEqual(
      calls.filter((call) => call.url.endsWith("/simulate/ads")).map((call) => call.body),
      [{ mlItemId: "CAT1", basis: "today" }],
    );
    assert.deepEqual(
      calls.filter((call) => call.url.endsWith("/api/rotina/simulate")).map((call) => call.body),
      [{ mlItemId: "CAT1", prices: [94.9] }],
    );
  });

  it("offers the PMA in the simulator and warns when the simulated price is below it", async () => {
    // Preço p/ ganhar 94,90 abaixo do PMA 96,00 (o piso que vale).
    const view = viewWith(
      [
        {
          mlItemId: "CAT1",
          imageUrl: null,
          catalogListing: true,
          floorAfterAdsPrice: 91.2,
          floorMcPrice: 88.7,
          pmaPrice: 96,
        },
      ],
      [catalogLive({ mlItemId: "CAT1", priceToWin: 94.9 })],
    );
    const action = view.actions.find((candidate) => candidate.rule === "catalog_losing")!;
    mock.method(globalThis, "fetch", async (input: unknown, init?: RequestInit) => {
      if (String(input).endsWith("/simulate/ads")) return Response.json(todayAds());
      const body = JSON.parse(String(init?.body)) as { prices: number[] };
      return Response.json({
        mlItemId: "CAT1",
        targetPercent: 2,
        inputsFrom: "refresh",
        inputsAt: "2026-11-10T09:00:00.000Z",
        feeRebate: null,
        blocked: null,
        results: [
          {
            price: body.prices[0],
            quoted: true,
            mlFeeAmount: 11.39,
            shippingCost: 20,
            marginPercent: 6.2,
            marginValue: 5.88,
            marginAfterAdsPercent: 3.2,
            marginAfterAdsValue: 3.04,
            decidingBasis: "afterAds",
            meetsTarget: true,
            lines: [],
          },
        ],
      });
    });

    const rendered = render(action);
    cleanup = rendered.unmount;
    openDetails(rendered.container);
    const simulateButton = findButton(rendered.container, "Simular a");
    assert.ok(simulateButton);
    await act(async () => {
      simulateButton.click();
    });
    await waitFor(() => {
      assert.match(text(rendered.container), /A R\$ 94,90:/);
    });
    assert.match(text(rendered.container), /Abaixo do PMA de R\$ 96,00 · faltam R\$ 1,10/);
    const shortcuts = rendered.container.querySelector('[aria-label="Atalhos de preço"]');
    assert.ok(shortcuts);
    assert.match(text(shortcuts as HTMLElement), /PMA\s*R\$ 96,00/);
  });
});

describe("RotinaActionRow: TACOS no card de Ajustar margem", () => {
  function marginCard(overrides: Parameters<typeof listing>[0]) {
    const view = viewWith([
      { mlItemId: "OWN5", imageUrl: null, marginPercent: 4, marginAfterAdsPercent: 1, ...overrides },
    ]);
    const action = view.actions.find((candidate) => candidate.rule === "margin_below_min");
    assert.ok(action, "falta a tarefa de margem");
    const rendered = render(action);
    cleanup = rendered.unmount;
    openDetails(rendered.container);
    const facts = rendered.container.querySelector('[aria-label="Números do anúncio"]');
    return text((facts as HTMLElement | null) ?? rendered.container);
  }

  it("shows the 7-day TACOS and its target when the listing runs ADS", () => {
    assert.match(marginCard({ tacosPercent: 3, adsStatus: "active" }), /TACOS 7 dias\s*3%\s*meta 10%/);
  });

  it("says when the listing has no ADS, so the margin has no ADS deduction", () => {
    assert.match(marginCard({ tacosPercent: 0, adsCost: 0, adsStatus: "idle" }), /TACOS 7 dias\s*sem ADS/);
  });

  it("says when the ADS spent without selling in the 7 days", () => {
    assert.match(
      marginCard({ tacosPercent: null, adsCost: 21, adsStatus: "active", marginAfterAdsPercent: null, marginPercent: 1 }),
      /TACOS 7 dias\s*—\s*R\$ 21,00 gastos sem venda/,
    );
  });

  it("says when Product Ads did not answer in the refresh", () => {
    assert.match(
      marginCard({ adsAvailable: false, tacosPercent: null, adsStatus: null, marginAfterAdsPercent: null, marginPercent: 1 }),
      /TACOS 7 dias\s*indisponível/,
    );
  });
});

describe("RotinaActionRow: Clássico ↔ Premium", () => {
  it("tags the listing type and simulates the same price in Premium, with its own minimum", async () => {
    const view = viewWith(
      [
        {
          mlItemId: "CAT2",
          imageUrl: null,
          catalogListing: true,
          listingTypeId: "gold_special",
          floorAfterAdsPrice: 91.2,
          floorMcPrice: 88.7,
        },
      ],
      [catalogLive({ mlItemId: "CAT2", priceToWin: 94.9 })],
    );
    const action = view.actions.find((candidate) => candidate.rule === "catalog_losing")!;
    const fetchMock = mock.method(globalThis, "fetch", async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/simulate/ads")) return Response.json(todayAds());
      const body = JSON.parse(String(init?.body)) as {
        prices?: number[];
        listingTypeId?: string;
      };
      if (url.endsWith("/api/rotina/simulate/floor")) {
        return Response.json({
          mlItemId: "CAT2",
          listingTypeId: body.listingTypeId,
          blocked: null,
          floor: {
            targetPercent: 2,
            stale: false,
            mcPrice: 97.1,
            afterAdsPrice: 99.4,
            afterAdsMissing: null,
            marginFloor: 99.4,
            pmaPrice: null,
            effectivePrice: 99.4,
            boundBy: "margin",
            discountBase: 100,
            maxDiscountPercent: 0,
            bands: [],
            reason: "ok",
            refined: true,
          },
        });
      }
      const premium = body.listingTypeId === "gold_pro";
      return Response.json({
        mlItemId: "CAT2",
        targetPercent: 2,
        inputsFrom: "refresh",
        inputsAt: "2026-11-10T09:00:00.000Z",
        feeRebate: null,
        currentListingTypeId: "gold_special",
        listingTypeId: premium ? "gold_pro" : "gold_special",
        blocked: null,
        results: [
          {
            price: body.prices![0],
            listingTypeId: premium ? "gold_pro" : "gold_special",
            quoted: true,
            mlFeeAmount: premium ? 16.13 : 11.39,
            shippingCost: 20,
            marginPercent: premium ? 1.2 : 6.2,
            marginValue: premium ? 1.14 : 5.88,
            marginAfterAdsPercent: premium ? -1.8 : 3.2,
            marginAfterAdsValue: premium ? -1.71 : 3.04,
            decidingBasis: "afterAds",
            meetsTarget: !premium,
            lines: [],
          },
        ],
      });
    });

    const rendered = render(action);
    cleanup = rendered.unmount;
    // O tipo aparece no card, ao lado de Próprio/Catálogo.
    assert.match(text(rendered.container), /Catálogo\s*Clássico/);

    openDetails(rendered.container);
    const simulateButton = findButton(rendered.container, "Simular a")!;
    await act(async () => {
      simulateButton.click();
    });
    await waitFor(() => {
      assert.match(text(rendered.container), /A R\$ 94,90:\s*Após ADS\s*3,2%/);
    });
    // No TACOS de 7 dias (o da rodada) e no tipo de hoje vale o mínimo da rodada.
    const sevenDays = [...rendered.container.querySelectorAll("button")].find(
      (button) => button.textContent === "7 dias",
    )!;
    await act(async () => {
      sevenDays.click();
    });
    await waitFor(() => assert.match(text(rendered.container), /Mínimo\s*R\$ 91,20/));

    const premiumTab = [...rendered.container.querySelectorAll('[role="tab"]')].find((tab) =>
      tab.textContent?.includes("Premium"),
    ) as HTMLButtonElement;
    assert.ok(premiumTab);
    await act(async () => {
      premiumTab.click();
    });
    await waitFor(() => {
      assert.match(text(rendered.container), /A R\$ 94,90 no Premium:\s*Após ADS\s*-1,8%/);
      assert.match(text(rendered.container), /Mínimo no Premium\s*R\$ 99,40/);
    });
    const content = text(rendered.container);
    assert.match(content, /abaixo do mínimo de 2%/);
    // O mínimo da rodada (Clássico) some no outro tipo.
    assert.doesNotMatch(content, /Mínimo\s*R\$ 91,20/);
    assert.match(content, /No Premium só muda a taxa do Mercado Livre/);
    // O Clássico testado antes fica em "Comparar", com a etiqueta do tipo.
    assert.match(content, /Comparar\s*R\$ 94,90\s*Clássico/);

    const calls = fetchMock.mock.calls.map((call) => ({
      url: String(call.arguments[0]),
      body: JSON.parse(String(call.arguments[1]?.body)),
    }));
    assert.deepEqual(
      calls.filter((call) => call.url.endsWith("/api/rotina/simulate")).map((call) => call.body),
      [
        { mlItemId: "CAT2", prices: [94.9] },
        { mlItemId: "CAT2", prices: [94.9], listingTypeId: "gold_pro" },
      ],
    );
    assert.deepEqual(
      calls.filter((call) => call.url.endsWith("/floor")).map((call) => call.body),
      [{ mlItemId: "CAT2", listingTypeId: "gold_pro" }],
    );
  });

  it("shows no type tag or switch when the snapshot has no listing type", () => {
    const view = viewWith(
      [{ mlItemId: "OWN9", imageUrl: null, listingTypeId: null, marginAfterAdsPercent: 0.5 }],
    );
    const action = view.actions.find((candidate) => candidate.listing.mlItemId === "OWN9")!;
    assert.ok(action);
    const rendered = render(action);
    cleanup = rendered.unmount;
    const content = text(rendered.container);
    assert.doesNotMatch(content, /Clássico|Premium/);
  });
});

describe("RotinaActionRow: TACOS de hoje ou 7 dias no Simular", () => {
  const inputs = {
    productCost: 60,
    extraCosts: 0,
    taxRatePercent: 10,
    mlFeeRebate: null,
    listingTypeId: "gold_special",
    listingTypeLabel: "Clássico",
    adsMetricsAvailable: true,
    tacosPercent: 3,
    adsCost: 21,
    adsUnitsSold: 7,
  };
  const costsAt = (price: number) => ({ mlFeeAmount: Math.round(price * 12) / 100, shippingCost: 0 });

  it("opens Ajustar margem on the 7-day TACOS, switches to today without quoting and finds the minimum with it", async () => {
    const view = viewWith([
      {
        mlItemId: "OWN9",
        imageUrl: null,
        marginPercent: 4,
        marginAfterAdsPercent: 1,
        floorAfterAdsPrice: 110,
        floorMcPrice: 105,
      },
    ]);
    const action = view.actions.find((candidate) => candidate.rule === "margin_below_min")!;
    assert.ok(action, "falta a tarefa de margem");
    const fetchMock = mock.method(globalThis, "fetch", async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body)) as { prices?: number[] };
      if (url.endsWith("/simulate/ads")) return Response.json(todayAds({ tacosPercent: 9 }));
      if (url.endsWith("/simulate/floor")) {
        return Response.json({
          mlItemId: "OWN9",
          listingTypeId: "gold_special",
          targetPercent: 2,
          blocked: null,
          floor: {
            targetPercent: 2,
            stale: false,
            mcPrice: 105,
            afterAdsPrice: 125,
            afterAdsMissing: null,
            marginFloor: 125,
            pmaPrice: null,
            effectivePrice: 125,
            boundBy: "margin",
            discountBase: 120,
            maxDiscountPercent: null,
            bands: [],
            reason: "ok",
            refined: true,
          },
        });
      }
      return Response.json({
        mlItemId: "OWN9",
        targetPercent: 2,
        inputsFrom: "refresh",
        inputsAt: "2026-11-10T09:00:00.000Z",
        feeRebate: null,
        currentListingTypeId: "gold_special",
        listingTypeId: "gold_special",
        salePrice: 100,
        blocked: null,
        inputs,
        results: body.prices!.map((price) => simulateMarginAtPrice(price, costsAt(price), inputs, 2)),
      });
    });
    const callsTo = (suffix: string) =>
      fetchMock.mock.calls
        .filter((call) => String(call.arguments[0]).endsWith(suffix))
        .map((call) => JSON.parse(String(call.arguments[1]?.body)));

    const rendered = render(action);
    cleanup = rendered.unmount;
    openDetails(rendered.container);
    const simulateButton = [...rendered.container.querySelectorAll("button")].find((button) =>
      button.textContent?.startsWith("Simular"),
    )!;
    await act(async () => {
      simulateButton.click();
    });
    await waitFor(() => assert.match(text(rendered.container), /A R\$ 110,00:/));
    const week = simulateMarginAtPrice(110, costsAt(110), inputs, 2);
    const today = simulateMarginAtPrice(110, costsAt(110), { ...inputs, tacosPercent: 9, adsCost: 18, adsUnitsSold: 2 }, 2);
    // Abre no TACOS de 7 dias: o da tarefa, sem chamada a mais, e vale o Mínimo da rodada.
    assert.match(text(rendered.container), new RegExp(`Após ADS\\s*${formatPercent(week.marginAfterAdsPercent).replace(".", "\\.")}`));
    assert.match(text(rendered.container), /Mínimo\s*R\$ 110,00/);
    assert.match(text(rendered.container), /últimos 7 dias, da atualização/);
    assert.deepEqual(callsTo("/simulate/ads"), []);

    const todayButton = [...rendered.container.querySelectorAll("button")].find(
      (button) => button.textContent === "Hoje",
    )!;
    await act(async () => {
      todayButton.click();
    });
    await waitFor(() =>
      assert.match(
        text(rendered.container),
        new RegExp(`Após ADS\\s*${formatPercent(today.marginAfterAdsPercent).replace(".", "\\.")}`),
      ),
    );
    assert.deepEqual(callsTo("/simulate/ads"), [{ mlItemId: "OWN9", basis: "today" }]);
    assert.equal(callsTo("/api/rotina/simulate").length, 1, "trocar a base não pode cotar no ML");
    assert.match(text(rendered.container), /TACOS de hoje lido às/);
    // O Mínimo da rodada é de 7 dias: no de hoje ele sai sob demanda.
    assert.doesNotMatch(text(rendered.container), /Mínimo\s*R\$ 110,00/);
    const compute = [...rendered.container.querySelectorAll("button")].find(
      (button) => button.textContent === "Calcular mínimo",
    )!;
    assert.ok(compute, "falta o Calcular mínimo no TACOS de hoje");
    await act(async () => {
      compute.click();
    });
    await waitFor(() => assert.match(text(rendered.container), /Mínimo\s*R\$ 125,00/));
    assert.deepEqual(callsTo("/simulate/floor"), [{ mlItemId: "OWN9", tacosBasis: "today" }]);

    const weekButton = [...rendered.container.querySelectorAll("button")].find(
      (button) => button.textContent === "7 dias",
    )!;
    await act(async () => {
      weekButton.click();
    });
    await waitFor(() => assert.match(text(rendered.container), /Mínimo\s*R\$ 110,00/));
    assert.equal(callsTo("/simulate/ads").length, 1, "voltar para 7 dias não lê nada");
    assert.equal(callsTo("/api/rotina/simulate").length, 1);
  });
});

describe("RotinaActionRow: linha compacta", () => {
  function marginAction() {
    const view = viewWith([
      {
        mlItemId: "OWN7",
        imageUrl: null,
        salePrice: 100,
        marginPercent: 4,
        marginAfterAdsPercent: 1,
        floorAfterAdsPrice: 110,
        floorMcPrice: 105,
      },
    ]);
    const action = view.actions.find((candidate) => candidate.rule === "margin_below_min");
    assert.ok(action, "falta a tarefa de margem");
    return action;
  }

  it("shows the problem, the target, the ML button and Feito, and keeps the numbers closed", () => {
    const action = marginAction();
    const rendered = render(action);
    cleanup = rendered.unmount;
    const content = text(rendered.container);
    assert.match(content, /→ Suba para R\$ 110,00/);
    const primary = [...rendered.container.querySelectorAll("a")].find(
      (link) => link.getAttribute("href") === action.links.primary.href,
    );
    assert.ok(primary, "falta o botão da tarefa no ML");
    assert.ok(findButton(rendered.container, "Feito"));
    assert.equal(rendered.container.querySelector('[aria-label="Números do anúncio"]'), null);
    assert.equal(rendered.container.querySelector('[aria-label="Até onde dá para ir"]'), null);
    const details = findButton(rendered.container, "Detalhes")!;
    assert.equal(details.getAttribute("aria-expanded"), "false");
  });

  it("opens every number once and drops the target from the line", () => {
    const rendered = render(marginAction());
    cleanup = rendered.unmount;
    openDetails(rendered.container);
    assert.equal(findButton(rendered.container, "Detalhes")!.getAttribute("aria-expanded"), "true");
    assert.ok(rendered.container.querySelector('[aria-label="Números do anúncio"]'));
    const content = text(rendered.container);
    assert.doesNotMatch(content, /→ Suba para/);
    assert.equal(content.split("R$ 110,00").length - 1, 1, "o mínimo aparece uma vez");
  });

  it("tags Próprio/Catálogo only when the list mixes both", () => {
    const action = marginAction();
    const mixed = renderIntoDocument(
      <TooltipProvider>
        <ul>
          <RotinaActionRow action={action} handlers={handlers()} timeZone={TZ} />
        </ul>
      </TooltipProvider>,
    );
    assert.match(text(mixed.container), /Próprio/);
    mixed.unmount();

    const filtered = renderIntoDocument(
      <TooltipProvider>
        <ul>
          <RotinaActionRow action={action} handlers={handlers()} timeZone={TZ} showSegment={false} />
        </ul>
      </TooltipProvider>,
    );
    cleanup = filtered.unmount;
    assert.doesNotMatch(text(filtered.container), /Próprio/);
  });

  it("says why the catalog listing loses, below the verdict", () => {
    const view = viewWith(
      [{ mlItemId: "CAT1", imageUrl: null, catalogListing: true, listingTypeId: "gold_pro" }],
      [
        catalogLive({
          mlItemId: "CAT1",
          priceToWin: 94.9,
          winnerItemId: "MLB900",
          winnerPrice: 96,
          boosts: {
            own: [
              { id: "free_installments", status: "opportunity" },
              { id: "same_day_shipping", status: "opportunity" },
            ],
            winner: [{ id: "same_day_shipping", status: "boosted" }],
          },
        }),
      ],
    );
    const action = view.actions.find((candidate) => candidate.rule === "catalog_losing")!;
    const rendered = render(action);
    cleanup = rendered.unmount;

    const list = within(rendered.container).getByRole("list", { name: "Por que você perde" });
    const items = within(list)
      .getAllByRole("listitem")
      .map((item) => (item.textContent ?? "").replace(/\u00a0/g, " "));
    assert.deepEqual(items, [
      "Quem ganha vende a R$ 96,00 e tem Envio no mesmo dia, que você não tem.",
      "O ML não está contando Parcelamento sem juros neste Premium.",
    ]);
    // Cada vantagem é um elemento próprio (a tag), não só texto corrido.
    assert.ok(within(list).getByText("Envio no mesmo dia"));
    assert.ok(within(list).getByText("Parcelamento sem juros"));
  });

  it("shows no reasons list when the read has no winner", () => {
    const view = viewWith(
      [{ mlItemId: "CAT1", imageUrl: null, catalogListing: true }],
      [catalogLive({ mlItemId: "CAT1", priceToWin: 94.9 })],
    );
    const action = view.actions.find((candidate) => candidate.rule === "catalog_losing")!;
    const rendered = render(action);
    cleanup = rendered.unmount;
    assert.equal(within(rendered.container).queryByRole("list", { name: "Por que você perde" }), null);
  });
});
