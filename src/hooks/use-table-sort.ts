"use client";

import { useMemo, useState } from "react";
import type { SortDirection, TableSort } from "@/components/ui/sortable-th";

/** Valor comparável de uma célula; `null` = sem valor (vai sempre para o fim). */
export type SortValue = string | number | null;

/**
 * Compara dois valores de ordenação. `null` fica no fim nas duas direções: um
 * anúncio sem margem calculada não deve subir para o topo ao inverter a ordem.
 */
export function compareSortValues(a: SortValue, b: SortValue, direction: SortDirection): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const dir = direction === "asc" ? 1 : -1;
  if (typeof a === "string" || typeof b === "string") {
    return dir * String(a).localeCompare(String(b), "pt-BR");
  }
  return dir * (a - b);
}

/**
 * Estado + ordenação genéricos para tabelas com colunas clicáveis.
 * `getValue` extrai o valor comparável de uma linha para uma dada chave.
 */
export function useTableSort<T, K extends string>(
  rows: T[],
  getValue: (row: T, key: K) => SortValue,
  initialSort: TableSort<K>,
) {
  const [sort, setSort] = useState<TableSort<K>>(initialSort);

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) =>
      compareSortValues(getValue(a, sort.key), getValue(b, sort.key), sort.direction),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);

  const onSortChange = (key: K) => {
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "desc" },
    );
  };

  return { sort, sortedRows, onSortChange };
}
