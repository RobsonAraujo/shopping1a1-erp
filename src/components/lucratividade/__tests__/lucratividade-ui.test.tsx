import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { renderIntoDocument } from "@/test-setup/render";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { MarginSummary } from "@/lib/lucratividade/margin-summary";
import { DEFAULT_LUCRATIVIDADE_VIEW } from "@/lib/lucratividade/period-presets";
import { MarginSummaryHero } from "../MarginSummaryHero";
import { PeriodBar } from "../PeriodBar";
import { parseTargetInput } from "../TargetMarginPopover";

const noop = () => {};

// DateRangePicker usa useIsMobile (matchMedia), que o jsdom não traz.
const originalMatchMedia = window.matchMedia;
before(() => {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
});
after(() => {
  window.matchMedia = originalMatchMedia;
});

function summary(overrides: Partial<MarginSummary>): MarginSummary {
  return {
    mode: "weighted",
    contributionPercent: 5.12,
    afterAdsPercent: 3.4,
    contributionValueTotal: 517,
    afterAdsValueTotal: 343,
    includedCount: 2,
    includedRevenue: 10100,
    includedUnits: 101,
    afterAdsIncludedCount: 2,
    pendingCount: 0,
    excluded: {
      count: 1,
      revenue: 200,
      units: 2,
      byReason: { missing_cost: 0, missing_tax: 1, kit_incomplete: 0, incomplete: 0 },
    },
    totalCount: 3,
    totalRevenue: 10300,
    totalUnits: 103,
    ...overrides,
  };
}

describe("PeriodBar", () => {
  it("starts on 'last 7 days' and keeps the simulation chip apart", () => {
    const { container, unmount } = renderIntoDocument(
      <PeriodBar
        view={DEFAULT_LUCRATIVIDADE_VIEW}
        range={{ from: "2026-09-30", to: "2026-10-06" }}
        customRange={{ from: "2026-09-30", to: "2026-10-06" }}
        loading={false}
        statusText={null}
        onSelectPreset={noop}
        onCommitCustom={noop}
        onSelectSimulation={noop}
        onReload={noop}
      />,
    );
    const pressed = [...container.querySelectorAll('button[aria-pressed="true"]')];
    assert.deepEqual(pressed.map((b) => b.textContent), ["7 dias"]);
    const labels = [...container.querySelectorAll("button")].map((b) => b.textContent);
    const presetLabels = labels.filter((l) =>
      ["Hoje", "Ontem", "7 dias", "Mês atual", "30 dias", "60 dias"].includes(l ?? ""),
    );
    assert.deepEqual(presetLabels, ["Hoje", "Ontem", "7 dias", "Mês atual", "30 dias", "60 dias"]);
    assert.ok(labels.includes("Personalizado"), "missing chip Personalizado");
    assert.ok(labels.some((l) => l?.includes("Simulação · preço de hoje")));
    assert.ok(!labels.includes("15 dias") && !labels.includes("90 dias"));
    unmount();
  });
});

describe("MarginSummaryHero", () => {
  it("shows the weighted margin, its R$ total and the excluded flag", () => {
    const { container, unmount } = renderIntoDocument(
      <TooltipProvider>
        <MarginSummaryHero
          summary={summary({})}
          isSimulation={false}
          rangeLabel="Últimos 7 dias · 30/09 – 06/10"
          loading={false}
          afterAdsUnavailableText={null}
          droppedListings={null}
          excludedFilterActive={false}
          onToggleExcludedFilter={noop}
          segment="all"
          segmentSummaries={null}
          onSelectSegment={noop}
        />
      </TooltipProvider>,
    );
    const text = container.textContent ?? "";
    assert.match(text, /Margem de contribuição/);
    assert.match(text, /5,12%/);
    assert.match(text, /de margem sobre/);
    assert.match(text, /1 fora da média/);
    assert.match(text, /Média ponderada pelo faturamento/);
    unmount();
  });

  it("shows total revenue and the own vs catalog strip, which selects a segment", () => {
    const selected: string[] = [];
    const { container, unmount } = renderIntoDocument(
      <TooltipProvider>
        <MarginSummaryHero
          summary={summary({})}
          isSimulation={false}
          rangeLabel="Últimos 7 dias · 30/09 – 06/10"
          loading={false}
          afterAdsUnavailableText={null}
          droppedListings={null}
          excludedFilterActive={false}
          onToggleExcludedFilter={noop}
          segment="all"
          segmentSummaries={{
            own: summary({
              contributionPercent: 18.2,
              totalRevenue: 2575,
              excluded: {
                count: 0,
                revenue: 0,
                units: 0,
                byReason: { missing_cost: 0, missing_tax: 0, kit_incomplete: 0, incomplete: 0 },
              },
            }),
            catalog: summary({ contributionPercent: 2.1, totalRevenue: 7725 }),
          }}
          onSelectSegment={(s) => selected.push(s)}
        />
      </TooltipProvider>,
    );
    const text = container.textContent ?? "";
    assert.match(text, /Faturamento/);
    assert.match(text, /10\.300,00/);
    assert.match(text, /103 un\. vendidas · 3 anúncios/);
    assert.match(text, /18,20%/);
    assert.match(text, /25% do total/);
    assert.match(text, /75% do total/);

    const catalogButton = container.querySelector(
      'button[aria-label="Ver só anúncios: Catálogo"]',
    ) as HTMLButtonElement | null;
    assert.ok(catalogButton);
    catalogButton.click();
    assert.deepEqual(selected, ["catalog"]);
    unmount();
  });

  it("names the segment in the title and hides the strip when filtered", () => {
    const { container, unmount } = renderIntoDocument(
      <TooltipProvider>
        <MarginSummaryHero
          summary={summary({})}
          isSimulation={false}
          rangeLabel={null}
          loading={false}
          afterAdsUnavailableText={null}
          droppedListings={null}
          excludedFilterActive={false}
          onToggleExcludedFilter={noop}
          segment="catalog"
          segmentSummaries={null}
          onSelectSegment={noop}
        />
      </TooltipProvider>,
    );
    const text = container.textContent ?? "";
    assert.match(text, /Margem de contribuição · só catálogo/);
    assert.equal(
      container.querySelector('[aria-label="Margem por tipo de anúncio"]'),
      null,
    );
    unmount();
  });

  it("labels the simulation as not the real margin", () => {
    const { container, unmount } = renderIntoDocument(
      <TooltipProvider>
        <MarginSummaryHero
          summary={summary({ mode: "simple", contributionValueTotal: null })}
          isSimulation
          rangeLabel={null}
          loading={false}
          afterAdsUnavailableText={null}
          droppedListings={null}
          excludedFilterActive={false}
          onToggleExcludedFilter={noop}
          segment="all"
          segmentSummaries={null}
          onSelectSegment={noop}
        />
      </TooltipProvider>,
    );
    const text = container.textContent ?? "";
    assert.match(text, /Margem simulada no preço de hoje/);
    assert.match(text, /Não é a margem real/);
    assert.match(text, /Média simples de 2 anúncios/);
    unmount();
  });
});

describe("parseTargetInput", () => {
  it("accepts comma, dot and a trailing %", () => {
    assert.equal(parseTargetInput("6"), 6);
    assert.equal(parseTargetInput("6,5"), 6.5);
    assert.equal(parseTargetInput("6.5 %"), 6.5);
  });

  it("rejects empty and out-of-range values", () => {
    assert.equal(parseTargetInput(""), null);
    assert.equal(parseTargetInput("101"), null);
    assert.equal(parseTargetInput("abc"), null);
  });
});

describe("MarginSummaryHero — faixa por canal de venda", () => {
  const split = {
    totalRevenue: 1146.75,
    hasB2b: true,
    items: [
      { channel: "retail" as const, units: 30, revenue: 896.1, revenueShare: 78.14, marginValue: -21.4, marginPercent: -2.39 },
      { channel: "b2b" as const, units: 9, revenue: 250.65, revenueShare: 21.86, marginValue: -18.18, marginPercent: -7.25 },
    ],
  };

  function renderHero(channelSplit: typeof split | null, isSimulation = false) {
    return renderIntoDocument(
      <TooltipProvider>
        <MarginSummaryHero
          summary={summary(isSimulation ? { mode: "simple" } : {})}
          isSimulation={isSimulation}
          rangeLabel="Hoje"
          loading={false}
          afterAdsUnavailableText={null}
          droppedListings={null}
          excludedFilterActive={false}
          onToggleExcludedFilter={noop}
          segment="catalog"
          segmentSummaries={null}
          onSelectSegment={noop}
          channelSplit={channelSplit}
        />
      </TooltipProvider>,
    );
  }

  it("shows retail vs B2B as a separate whole: its own 100% bar, share and margin", () => {
    const { container, unmount } = renderHero(split);
    const panel = container.querySelector(
      '[aria-label="Faturamento e margem por canal de venda"]',
    );
    assert.ok(panel, "painel por canal ausente");
    // deixa claro que é outra divisão das mesmas vendas, não a continuação da faixa de cima
    assert.match(panel.textContent ?? "", /Varejo \+ B2B = 100% do faturamento/);

    const bar = panel.querySelector('[role="img"]');
    assert.ok(bar, "barra de proporção ausente");
    assert.match(bar.getAttribute("aria-label") ?? "", /Varejo: .*\(78%\); B2B: .*\(22%\)/);
    assert.equal(bar.children.length, 2);

    const list = panel.querySelector('[aria-label="Margem por canal de venda"]');
    assert.ok(list);
    const text = list.textContent ?? "";
    assert.match(text, /Varejo/);
    assert.match(text, /78% do faturamento/);
    assert.match(text, /22% do faturamento/);
    assert.match(text, /-7,25%/);
    unmount();
  });

  it("stays hidden without B2B and in the simulation", () => {
    const selector = '[aria-label="Faturamento e margem por canal de venda"]';
    const none = renderHero({ ...split, hasB2b: false });
    assert.equal(none.container.querySelector(selector), null);
    none.unmount();
    const sim = renderHero(split, true);
    assert.equal(sim.container.querySelector(selector), null);
    sim.unmount();
  });
});
