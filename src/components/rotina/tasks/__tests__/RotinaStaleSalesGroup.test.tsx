import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { within } from "@testing-library/dom";
import { act, renderIntoDocument } from "@/test-setup/render";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { RotinaActionHandlers } from "@/components/rotina/tasks/RotinaActionRow";
import { RotinaStaleSalesGroup } from "@/components/rotina/tasks/RotinaStaleSalesGroup";
import { buildRotinaView } from "@/lib/rotina/view/view";
import { NOW, TZ, listing, settings } from "@/lib/rotina/__tests__/fixtures";

const handlers: RotinaActionHandlers = {
  busy: false,
  onDone: () => {},
  onSnooze: () => {},
  onDismiss: () => {},
  onRecalculate: () => {},
  onSaveTarget: async () => true,
};

function staleActions() {
  return buildRotinaView({
    now: NOW,
    timeZone: TZ,
    settings: settings(),
    health: [
      listing({
        mlItemId: "OWN9",
        title: "Parado",
        lastSaleAt: "2026-11-01T12:00:00.000Z",
        adsStatus: "idle",
        hasPromotion: false,
        regularPrice: null,
        salePrice: 100,
        floorAfterAdsPrice: 84,
      }),
    ],
    catalogLive: [],
    targets: new Map(),
    states: [],
    lastRun: null,
    lastCompleteRunAt: "2026-11-10T09:00:00.000Z",
  }).staleSalesActions;
}

/** `Intl` usa espaço não separável depois do "R$". */
function plain(value: string | null | undefined): string {
  return (value ?? "").replace(/[  ]/g, " ");
}

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

describe("RotinaStaleSalesGroup", () => {
  it("opens the same numbers, minimum and simulator as the other cards", () => {
    const rendered = renderIntoDocument(
      <TooltipProvider>
        <RotinaStaleSalesGroup
          actions={staleActions()}
          handlers={handlers}
          days={3}
          onDaysChange={() => {}}
          salesWindowDays={30}
          configuredWindowDays={30}
          onOpenTargets={() => {}}
          open
          onToggle={() => {}}
          timeZone={TZ}
        />
      </TooltipProvider>,
    );
    cleanup = rendered.unmount;
    const screen = within(rendered.container);

    assert.match(plain(rendered.container.textContent), /→ Dá para baixar até R\$ 84,00/);
    assert.equal(screen.queryByRole("region", { name: "Números do anúncio" }), null);

    const details = screen.getByRole("button", { name: "Detalhes" });
    act(() => {
      details.click();
    });

    assert.equal(details.getAttribute("aria-expanded"), "true");
    const numbers = screen.getByRole("region", { name: "Números do anúncio" });
    assert.match(numbers.textContent ?? "", /ADSSem campanha/);
    assert.ok(screen.getByRole("region", { name: "Até onde dá para ir" }));
    assert.ok(screen.getByRole("button", { name: "Simular preço" }));
    assert.ok(screen.getByRole("link", { name: "Abrir Product Ads" }));
    assert.ok(screen.getByRole("link", { name: "Abrir promoções" }));
    // O alvo some da frase quando o painel do mínimo mostra o mesmo número.
    assert.doesNotMatch(plain(rendered.container.textContent), /→ Dá para baixar/);
  });
});
