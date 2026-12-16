"use client";

import {
  RotinaActionRow,
  type RotinaActionHandlers,
} from "@/components/rotina/tasks/RotinaActionRow";
import {
  RotinaOtherTasks,
  type RotinaOtherTask,
} from "@/components/rotina/tasks/RotinaOtherTasks";
import { RotinaThumb } from "@/components/rotina/RotinaThumb";
import { ItemPageLink } from "@/components/shared/listings/ItemPageLink";
import type { RotinaRuleKey } from "@/lib/rotina/rules/rule-registry";
import type { ActionProductBlock } from "@/lib/rotina/view/view-summary";

/**
 * Opções de venda do mesmo produto na mesma tarefa: o produto aparece uma vez
 * (foto e título) e as opções (Clássico, Premium…) vêm logo abaixo, uma linha
 * cada, recuadas, com o tipo em destaque e as próprias ações.
 */
export function RotinaProductBlock({
  block,
  handlers,
  timeZone,
  showSegment = true,
  otherTasks = [],
  onOpenTask,
}: {
  block: ActionProductBlock;
  handlers: RotinaActionHandlers;
  timeZone: string;
  showSegment?: boolean;
  /** Tarefas das opções deste produto em outros grupos ("também em"). */
  otherTasks?: readonly RotinaOtherTask[];
  onOpenTask?: (rule: RotinaRuleKey) => void;
}) {
  const { lead } = block;
  const listing = lead.listing;
  return (
    <li className="bg-[var(--card)]">
      <div className="flex items-center gap-3.5 px-4 pb-1 pt-4 sm:px-5">
        <ItemPageLink mlItemId={listing.mlItemId} tabIndex={-1} aria-hidden className="shrink-0">
          <RotinaThumb src={listing.imageUrl} size={44} className="size-11 rounded-lg" />
        </ItemPageLink>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-[var(--foreground)]" title={listing.title}>
            <ItemPageLink mlItemId={listing.mlItemId}>{listing.title}</ItemPageLink>
          </p>
          <p className="mt-0.5 truncate text-[13px] text-[var(--muted-foreground)]">
            <span className="font-medium text-[var(--foreground)]">
              {block.actions.length} opções de venda
            </span>
            {listing.saleOption ? ` · ${listing.saleOption.optionsLabel}` : ""}
            {listing.sku ? ` · ${listing.sku}` : ""}
          </p>
        </div>
      </div>
      <ul className="divide-y divide-[var(--border)]/70 sm:pl-[58px]">
        {block.actions.map((action) => (
          <RotinaActionRow
            key={action.id}
            action={action}
            handlers={handlers}
            timeZone={timeZone}
            showSegment={showSegment}
            nested
          />
        ))}
      </ul>
      {otherTasks.length > 0 ? (
        <RotinaOtherTasks
          tasks={otherTasks}
          onOpenTask={onOpenTask}
          className="border-t border-[var(--border)]/70 px-4 py-2.5 sm:px-5"
        />
      ) : null}
    </li>
  );
}
