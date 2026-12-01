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
    hint: "Tudo que está fisicamente com vocês: o separado para o Depósito Flex/Agência mais o não separado. É o livro da Maipo: muda com entradas, vendas que saem do galpão, saídas e ajustes. Exemplo: 10 separados no depósito + 20 não separados = 30 no galpão.",
  },
  unseparated: {
    label: "Não separado",
    hint: "O que ainda não foi separado para o Depósito Flex/Agência: Total no galpão menos o depósito. Ninguém digita, é conta. Exemplo: 30 no galpão − 10 no depósito = 20 não separados.",
  },
  deposit: {
    label: "Depósito Flex/Agência",
    hint: "O \"estoque no depósito\" que o Mercado Livre mostra: o que está separado para vender por Flex, Agência e Coleta. Vem do ML, que desconta a cada venda. Exemplo: você deixou 10 no depósito no ML; saem 2 vendas Flex, e o ML passa a mostrar 8.",
  },
  full: {
    label: "Full",
    hint: "Tudo que está com o Mercado Livre nos centros dele: o que está à venda e o que ainda não está (em transferência, retirada, sem cobertura fiscal…). Perdidas pelo ML ficam fora. Vem do ML: as vendas Full baixam lá, e o que chega ao Full sai do galpão sozinho, sem registrar envio. Exemplo: 35 à venda + 5 em transferência = 40 no Full.",
  },
  total: {
    label: "Total",
    hint: "Total no galpão mais o Full. Exemplo: 30 no galpão + 40 no Full = 70.",
  },
} as const;

/**
 * O campo "A caminho do Full" da contagem do inventário: o que é e por que
 * existe. O ícone de ajuda da coluna, o tour do inventário e o guia usam daqui.
 */
export const STOCK_COUNT_IN_TRANSIT = {
  label: "A caminho do Full",
  what: "Mercadoria que você já despachou para o Full e o Mercado Livre ainda não recebeu (no ML, aparece em \"A caminho\"). Ela não está mais na prateleira, mas continua no Total no galpão: a Maipo só tira quando o Full receber.",
  effect: "Informe aqui quantas unidades estão a caminho. O inventário não desconta essas unidades agora; quem desconta é a entrada no Full, uma vez só, quando elas chegarem.",
  example: "Segunda você manda 50 para o Full. Terça, no inventário, o sistema espera 80 e você conta 30: informe 30 em Contado e 50 aqui, e não falta nada. Quinta o Full recebe as 50 e o galpão fica com 30, certo.",
  rule: "Se deixar em branco, as 50 saem duas vezes: na terça, como falta no inventário, e na quinta, quando o Full receber. O galpão fica com 50 a menos do que você tem.",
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
