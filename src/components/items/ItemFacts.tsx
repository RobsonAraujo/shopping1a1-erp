import type { ReactNode } from "react";
import { SectionCard } from "@/components/items/SectionCard";
import { formatDateBR } from "@/lib/format-date";
import type { ItemBody } from "@/lib/mercadolibre/types";

const CONDITION: Record<string, string> = {
  new: "Novo",
  used: "Usado",
  refurbished: "Recondicionado",
};

function variationLabel(variation: NonNullable<ItemBody["variations"]>[number]): string {
  const names = variation.attribute_combinations
    ?.map((attribute) => attribute.value_name?.trim())
    .filter(Boolean);
  return names && names.length > 0 ? names.join(" / ") : `Variação ${variation.id}`;
}

export function ItemVariationsCard({ variations }: { variations: NonNullable<ItemBody["variations"]> }) {
  return (
    <SectionCard title="Estoque por variação">
      <dl className="mt-2 divide-y divide-[var(--border)]">
        {variations.map((variation) => (
          <div key={variation.id} className="flex justify-between gap-4 py-3 text-sm">
            <dt className="min-w-0 break-words text-[var(--foreground)]">
              {variationLabel(variation)}
            </dt>
            <dd className="font-semibold tabular-nums text-[var(--foreground)]">
              {(variation.available_quantity ?? 0).toLocaleString("pt-BR")}
            </dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}

/** Dados fixos do anúncio: servem de consulta, por isso ficam no fim e discretos. */
export function ItemFacts({ item, category }: { item: ItemBody; category: ReactNode }) {
  return (
    <dl className="flex flex-wrap gap-x-12 gap-y-4 px-2 text-sm">
      {item.category_id ? <Fact label="Categoria">{category}</Fact> : null}
      {item.condition ? (
        <Fact label="Condição">{CONDITION[item.condition] ?? item.condition}</Fact>
      ) : null}
      {item.date_created ? <Fact label="Criado em">{formatDateBR(item.date_created)}</Fact> : null}
    </dl>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-[var(--muted-foreground)]">{label}</dt>
      <dd className="text-[var(--foreground)]">{children}</dd>
    </div>
  );
}
