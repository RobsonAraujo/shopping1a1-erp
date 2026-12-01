import type { StockMovementType } from "@/generated/prisma";

/**
 * Nomes e explicações dos números do estoque, numa fonte só: Posição, gaveta
 * do produto, guia, extrato e inventário usam daqui. Renomear um número é
 * mudar uma linha.
 *
 * No código, o Total no galpão é `own` (o local `own` do livro) e o Não
 * separado é `unseparated` (`stock-position.ts`).
 */
export const STOCK_NUMBERS = {
  own: {
    label: "Total no galpão",
    hint: "Tudo que está fisicamente com vocês: o separado para o Depósito Flex/Agência mais o não separado. É o livro da Maipo: muda com entradas, vendas que saem do galpão, saídas e ajustes.",
  },
  unseparated: {
    label: "Não separado",
    hint: "O que ainda não foi separado para o Depósito Flex/Agência: Total no galpão menos o depósito. Ninguém digita, é conta.",
  },
  deposit: {
    label: "Depósito Flex/Agência",
    hint: "O \"estoque no depósito\" que o Mercado Livre mostra: o que está separado para vender por Flex, Agência e Coleta. Vem do ML, que desconta a cada venda.",
  },
  full: {
    label: "Full",
    hint: "Tudo que está com o Mercado Livre nos centros dele: o que está à venda e o que ainda não está (em transferência, retirada, sem cobertura fiscal…). Perdidas pelo ML ficam fora. Vem do ML: as vendas Full baixam lá, e o que chega ao Full sai do galpão sozinho, sem registrar envio.",
  },
  total: {
    label: "Total",
    hint: "Total no galpão mais o Full.",
  },
} as const;

/** Local de uma movimentação no extrato (`StockLocation`). */
export const STOCK_LOCATION_LABEL = {
  own: "Galpão",
  full: "Full",
} as const;

/** Nome de cada tipo de movimentação no extrato. */
export const MOVEMENT_TYPE_LABEL: Record<StockMovementType, string> = {
  opening: "Saldo inicial",
  entry: "Entrada",
  entry_reversal: "Estorno de entrada",
  sale: "Venda",
  sale_reversal: "Venda cancelada",
  return_in: "Devolução",
  full_transfer: "Envio ao Full",
  full_return: "Voltou do Full",
  full_inbound: "Entrou no Full",
  adjustment: "Ajuste",
  manual_out: "Saída manual",
  inventory_count: "Inventário",
};

/** Nome da movimentação no extrato; o "Desfazer" de uma entrada no Full aparece como tal. */
export function movementTypeLabel(type: StockMovementType, sourceType: string): string {
  if (type === "full_inbound" && sourceType === "manual") return "Entrou no Full (desfeito)";
  return MOVEMENT_TYPE_LABEL[type];
}
