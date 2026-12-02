import {
  ROTINA_RULE_KEYS,
  type RotinaRuleKey,
  type RotinaSegment,
} from "@/lib/rotina/rules/rule-registry";
import type { RotinaActionView } from "@/lib/rotina/view/view";
import type { ActionBucket } from "@/lib/rotina/view/visibility";

/**
 * Contas da tela a partir da lista de ações — client-safe (só tipos de
 * `view.ts`). Roda depois das decisões otimistas: marcar "feito" move o
 * contador na hora, sem esperar o servidor.
 */

export type ActionOverride = {
  bucket: ActionBucket;
  doneToday: boolean;
  handledToday: boolean;
  snoozedUntil?: string | null;
};

export type SegmentFilter = "all" | RotinaSegment;

export function applyActionOverrides(
  actions: readonly RotinaActionView[],
  overrides: ReadonlyMap<string, ActionOverride>,
): RotinaActionView[] {
  if (overrides.size === 0) return actions.slice();
  return actions.map((action) => {
    const override = overrides.get(action.id);
    if (!override) return action;
    return {
      ...action,
      bucket: override.bucket,
      doneToday: override.doneToday,
      handledToday: override.handledToday,
      continues: override.bucket === "active" ? action.continues : false,
      snoozedUntil:
        override.snoozedUntil !== undefined ? override.snoozedUntil : action.snoozedUntil,
      // A hora certa chega com o recarregamento; até lá, sem hora.
      decidedAt: null,
    };
  });
}

export function inSegment(action: RotinaActionView, segment: SegmentFilter): boolean {
  return segment === "all" || action.segment === segment;
}

export type ActionSummary = {
  active: number;
  newToday: number;
  doneToday: number;
  /** Feitas + adiadas + ignoradas hoje: o que enche a barra do dia. */
  handledToday: number;
  snoozedToday: number;
  dismissedToday: number;
  bySegment: Record<RotinaSegment, number>;
  byRule: Record<RotinaSegment, Partial<Record<RotinaRuleKey, number>>>;
};

export function summarizeActions(actions: readonly RotinaActionView[]): ActionSummary {
  const summary: ActionSummary = {
    active: 0,
    newToday: 0,
    doneToday: 0,
    handledToday: 0,
    snoozedToday: 0,
    dismissedToday: 0,
    bySegment: { own: 0, catalog: 0 },
    byRule: { own: {}, catalog: {} },
  };
  for (const action of actions) {
    if (action.doneToday) summary.doneToday += 1;
    if (action.handledToday) {
      summary.handledToday += 1;
      if (action.bucket === "snoozed") summary.snoozedToday += 1;
      if (action.bucket === "dismissed") summary.dismissedToday += 1;
    }
    if (action.bucket !== "active") continue;
    summary.active += 1;
    if (action.isNew) summary.newToday += 1;
    summary.bySegment[action.segment] += 1;
    const bucket = summary.byRule[action.segment];
    bucket[action.rule] = (bucket[action.rule] ?? 0) + 1;
  }
  return summary;
}

export type ActionGroup = { rule: RotinaRuleKey; actions: RotinaActionView[] };

/** Ações ativas agrupadas por tarefa, na ordem do registro. */
export function groupActiveByRule(
  actions: readonly RotinaActionView[],
  segment: SegmentFilter,
): ActionGroup[] {
  const byRule = new Map<RotinaRuleKey, RotinaActionView[]>();
  for (const action of actions) {
    if (action.bucket !== "active" || !inSegment(action, segment)) continue;
    const list = byRule.get(action.rule) ?? [];
    list.push(action);
    byRule.set(action.rule, list);
  }
  return ROTINA_RULE_KEYS.filter((rule) => byRule.has(rule)).map((rule) => ({
    rule,
    actions: byRule.get(rule)!,
  }));
}

/** Chave do produto físico de uma ação: o principal das opções de venda, ou o próprio MLB. */
export function actionProductKey(action: RotinaActionView): string {
  return action.listing.saleOption?.principalMlItemId ?? action.listing.mlItemId;
}

/** As ações de uma tarefa que são do mesmo produto (opções de venda juntas). */
export type ActionProductBlock = {
  key: string;
  /** O que representa o produto (foto, título): o principal, se tem esta tarefa. */
  lead: RotinaActionView;
  /** Principal primeiro, depois Clássico e Premium. */
  actions: RotinaActionView[];
};

const LISTING_TYPE_ORDER: Record<string, number> = { gold_special: 0, gold_pro: 1 };

/**
 * Junta, dentro de uma tarefa, as opções de venda (Clássico, Premium…) do
 * mesmo produto num bloco. O bloco entra onde aparece a opção de maior
 * prioridade (a ordem que a tarefa já trouxe); produto sem opções vira um
 * bloco de uma ação só.
 */
export function groupActionsByProduct(actions: readonly RotinaActionView[]): ActionProductBlock[] {
  const blocks: ActionProductBlock[] = [];
  const byKey = new Map<string, ActionProductBlock>();
  for (const action of actions) {
    const key = actionProductKey(action);
    const existing = byKey.get(key);
    if (existing) {
      existing.actions.push(action);
      continue;
    }
    const block = { key, lead: action, actions: [action] };
    byKey.set(key, block);
    blocks.push(block);
  }
  for (const block of blocks) {
    if (block.actions.length < 2) continue;
    block.actions.sort(
      (a, b) =>
        Number(b.listing.mlItemId === block.key) - Number(a.listing.mlItemId === block.key) ||
        (LISTING_TYPE_ORDER[a.listing.listingTypeId ?? ""] ?? 9) -
          (LISTING_TYPE_ORDER[b.listing.listingTypeId ?? ""] ?? 9) ||
        a.listing.mlItemId.localeCompare(b.listing.mlItemId),
    );
    block.lead = block.actions[0];
  }
  return blocks;
}
