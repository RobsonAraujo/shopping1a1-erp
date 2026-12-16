"use client";

import { Info } from "lucide-react";
import {
  RotinaActionRow,
  type RotinaActionHandlers,
} from "@/components/rotina/tasks/RotinaActionRow";
import { RotinaGroupHeader } from "@/components/rotina/tasks/RotinaGroupHeader";
import type { RotinaOtherTask } from "@/components/rotina/tasks/RotinaOtherTasks";
import { RotinaProductBlock } from "@/components/rotina/tasks/RotinaProductBlock";
import { groupActionsByProduct } from "@/lib/rotina/view/view-summary";
import { TACOS_RULES, type RotinaRuleKey } from "@/lib/rotina/rules/rule-registry";
import type { RotinaActionView } from "@/lib/rotina/view/view";
import { cn } from "@/lib/utils";

const PREVIEW_NAMES = 2;

/**
 * "Kit Facas, Panela Inox e mais 3" — a tarefa e em quem ela cai. As opções
 * de venda do mesmo produto contam uma vez (não "Cabo, Cabo e mais 2").
 */
export function previewNames(products: readonly RotinaActionView[]): string {
  const names = products.slice(0, PREVIEW_NAMES).map((action) => action.listing.title);
  const rest = products.length - names.length;
  return rest > 0 ? `${names.join(", ")} e mais ${rest}` : names.join(", ");
}

function rotinaGroupId(rule: RotinaRuleKey): string {
  return `rotina-group-${rule}`;
}

/**
 * Nas tarefas que dependem do TACOS: a conta é sempre a dos últimos 7 dias do
 * Atualizar. Aviso discreto (cinza), não alerta.
 */
function TacosBasisNote({ lastRunLabel }: { lastRunLabel: string | null }) {
  return (
    <p className="flex items-start gap-1.5 px-4 pb-3 text-[13px] leading-relaxed text-[var(--muted-foreground)] sm:pl-[86px] sm:pr-5">
      <Info className="mt-0.5 size-3.5 shrink-0 opacity-70" aria-hidden />
      <span>
        Margem após ADS e TACOS dos últimos 7 dias
        {lastRunLabel ? `, da atualização de ${lastRunLabel}` : ""}. Para testar com o TACOS de
        hoje, use Simular.
      </span>
    </p>
  );
}

/**
 * Um grupo da lista do dia = uma tarefa ("Colocar promoção: X, Y, Z"). Começa
 * fechado: a pilha de grupos fechados é o resumo do que tem para hoje. Aberto,
 * cada anúncio é uma linha (`RotinaActionRow`), separada por divisória.
 */
export function RotinaTaskGroup({
  rule,
  actions,
  handlers,
  timeZone,
  open,
  onToggle,
  lastRunLabel = null,
  showSegment = true,
  otherTasksOf,
  onOpenTask,
}: {
  rule: RotinaRuleKey;
  actions: RotinaActionView[];
  handlers: RotinaActionHandlers;
  timeZone: string;
  open: boolean;
  onToggle: () => void;
  /** "hoje às 09:12" — de quando são os números das tarefas (aviso do TACOS). */
  lastRunLabel?: string | null;
  /** Etiqueta Próprio/Catálogo nas linhas: só quando a lista mostra os dois. */
  showSegment?: boolean;
  /**
   * Opções de venda: tarefas das opções de um produto em **outros** grupos
   * (o atalho "Premium também em: …"). Ausente = sem atalho.
   */
  otherTasksOf?: (productKey: string, rule: RotinaRuleKey) => RotinaOtherTask[];
  /** Abre outro grupo e rola até ele. */
  onOpenTask?: (rule: RotinaRuleKey) => void;
}) {
  const fresh = actions.filter((action) => action.isNew).length;
  const sectionId = rotinaGroupId(rule);
  const panelId = `${sectionId}-panel`;
  const blocks = groupActionsByProduct(actions);
  const products = blocks.map((block) => block.lead);

  return (
    <section
      id={sectionId}
      className={cn(
        "overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] transition-shadow",
        open ? "shadow-sm" : "hover:shadow-sm",
      )}
    >
      <RotinaGroupHeader
        rule={rule}
        count={actions.length}
        fresh={fresh}
        preview={previewNames(products)}
        thumbs={products.map((action) => ({ id: action.id, src: action.listing.imageUrl }))}
        open={open}
        onToggle={onToggle}
        panelId={panelId}
      />
      {open ? (
        <div id={panelId}>
          {TACOS_RULES.has(rule) ? <TacosBasisNote lastRunLabel={lastRunLabel} /> : null}
          <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {blocks.map((block) =>
              block.actions.length > 1 ? (
                <RotinaProductBlock
                  key={`product:${block.key}`}
                  block={block}
                  handlers={handlers}
                  timeZone={timeZone}
                  showSegment={showSegment}
                  otherTasks={otherTasksOf?.(block.key, rule) ?? []}
                  onOpenTask={onOpenTask}
                />
              ) : (
                <RotinaActionRow
                  key={block.lead.id}
                  action={block.lead}
                  handlers={handlers}
                  timeZone={timeZone}
                  showSegment={showSegment}
                  otherTasks={
                    block.lead.listing.saleOption ? (otherTasksOf?.(block.key, rule) ?? []) : []
                  }
                  onOpenTask={onOpenTask}
                />
              ),
            )}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
