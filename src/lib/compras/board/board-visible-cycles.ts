/**
 * Ciclos que o board de fato mostra. Produto desativado (`Product.active =
 * false`) some do Kanban, mas o ciclo aberto dele continua no banco — é ele
 * que volta o card quando o produto é reativado. Quem conta "o que tem no
 * board" (excluir coluna, resumo do Início) aplica este filtro, senão conta
 * cards que o usuário não vê nem consegue mover.
 */
export function withoutInactiveProductCycles<T extends { mlItemId: string }>(
  cycles: T[],
  inactiveIds: Set<string>,
): T[] {
  if (inactiveIds.size === 0) return cycles;
  return cycles.filter((cycle) => !inactiveIds.has(cycle.mlItemId));
}
