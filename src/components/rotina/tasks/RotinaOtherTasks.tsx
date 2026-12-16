"use client";

import { OptionTypeBadge } from "@/components/products/OptionTypeBadge";
import { listingTypeName } from "@/lib/products/listing-groups/listing-option-label";
import { ROTINA_RULES, type RotinaRuleKey } from "@/lib/rotina/rules/rule-registry";
import { cn } from "@/lib/utils";

/**
 * Tarefa de uma opção de venda do mesmo produto em outro grupo (ex.: a
 * Premium em "Ajustar margem"), para o atalho "também em".
 */
export type RotinaOtherTask = {
  rule: RotinaRuleKey;
  mlItemId: string;
  listingTypeId: string | null;
};

/** "Premium também em: Ajustar margem → · Colocar promoção →" */
export function RotinaOtherTasks({
  tasks,
  onOpenTask,
  className,
}: {
  tasks: readonly RotinaOtherTask[];
  onOpenTask?: (rule: RotinaRuleKey) => void;
  className?: string;
}) {
  if (tasks.length === 0) return null;
  const byOption = new Map<string, RotinaOtherTask[]>();
  for (const task of tasks) {
    const list = byOption.get(task.mlItemId) ?? [];
    list.push(task);
    byOption.set(task.mlItemId, list);
  }
  return (
    <div className={cn("flex flex-col gap-1 text-[13px] text-[var(--muted-foreground)]", className)}>
      {[...byOption.values()].map((optionTasks) => (
        <p key={optionTasks[0].mlItemId} className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <OptionTypeBadge
            label={listingTypeName(optionTasks[0].listingTypeId)}
            listingTypeId={optionTasks[0].listingTypeId}
            className="px-1.5 text-xs"
          />
          <span>também em:</span>
          {optionTasks.map((task, index) => (
            <span key={task.rule} className="inline-flex items-center">
              {onOpenTask ? (
                <button
                  type="button"
                  onClick={() => onOpenTask(task.rule)}
                  className="cursor-pointer font-medium text-[var(--primary)] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  {ROTINA_RULES[task.rule].taskLabel} →
                </button>
              ) : (
                <span className="font-medium text-[var(--foreground)]">
                  {ROTINA_RULES[task.rule].taskLabel}
                </span>
              )}
              {index < optionTasks.length - 1 ? <span aria-hidden>·</span> : null}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
