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
    hint: "Tudo que está com o Mercado Livre nos centros dele: o que está à venda e o que ainda não está (em transferência, retirada, sem cobertura fiscal…). Perdidas pelo ML ficam fora. Vem do ML, e as vendas Full baixam lá.",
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
