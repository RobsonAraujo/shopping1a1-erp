import { STOCK_COUNT_IN_TRANSIT } from "@/lib/stock/stock-labels";
import type { TutorialDefinition } from "@/lib/tutorials/tutorial-types";

/**
 * Tour da contagem do inventário (`/dashboard/inventory/inventario/[id]`): o
 * congelamento por produto, o esperado, "a caminho do Full" e o aprovar.
 * Âncoras `data-tour` em `StockCountDetailView` e `StockCountLineRow`.
 */
export const estoqueInventario = {
  key: "estoque-inventario",
  version: 1,
  // A rota tem o id da contagem: o tour roda na contagem aberta.
  path: null,
  title: "Como fazer o inventário",
  replayHint: "Para rever, clique em {tour} Ver o tour, no topo da contagem.",
  steps: [
    {
      title: "Como fazer o inventário",
      body: [
        "Você conta o que está no galpão, a Maipo compara com o esperado e, quando você aprovar, corrige o estoque.",
        "Este tour mostra o passo a passo e as regras. Leva um minuto.",
      ],
    },
    {
      target: "count-notice",
      title: "O inventário congela cada produto",
      body: [
        "Na hora em que você digita a contagem de um produto, ele congela. O que saiu do galpão antes já está no que você contou; o que vender depois baixa normalmente.",
        "Por isso dá para contar com o dia andando, sem parar as vendas.",
      ],
      example:
        "Contou 20 às 9h e 5 saíram às 14h: fica 15. Saíram 5 às 8h e você contou 15 às 9h: fica 15, sem descontar duas vezes.",
      rule: "O Full não entra no inventário: conte só o galpão.",
    },
    {
      target: "count-col-expected",
      title: "Esperado no galpão",
      body: [
        "Quanto você deve encontrar: o Total no galpão (Depósito Flex/Agência + não separado) na abertura do inventário.",
        "Já soma os pedidos vendidos que ainda estão aí esperando a coleta: a venda baixa na hora, mas a mercadoria só sai quando o pedido é despachado.",
      ],
      example: "O sistema tem 20 e há 2 pedidos esperando a coleta: o esperado é 22. Conte também os pedidos embalados.",
    },
    {
      target: "count-input",
      title: "Contado",
      body: [
        "Digite o que encontrou logo depois de contar. A hora fica marcada embaixo (\"às 14:32\"): é a hora em que o produto congela. Na primeira digitação, aparece \"salvando…\" até a hora chegar.",
        "Em branco é \"não contado\", diferente de 0, e não ajusta nada. Enter salva na hora e pula para o próximo.",
      ],
      example:
        "Contou 12 e digitou às 14:32: o produto congela às 14:32. Viu que eram 13? Corrija para 13, e a hora continua 14:32.",
      rule: "Vai contar de novo mais tarde? Use Recontar, ao lado da hora: ele apaga a contagem e a hora, e a nova contagem marca a hora nova. Assim, o que vendeu no meio do caminho não sai duas vezes. Só digitou errado? Troque o número: a hora continua.",
    },
    {
      target: "count-col-transit",
      title: STOCK_COUNT_IN_TRANSIT.label,
      body: [STOCK_COUNT_IN_TRANSIT.what, STOCK_COUNT_IN_TRANSIT.effect],
      example: STOCK_COUNT_IN_TRANSIT.example,
      rule: STOCK_COUNT_IN_TRANSIT.rule,
    },
    {
      target: "count-col-diff",
      title: "Diferença",
      body: [
        "Contado (mais o que está a caminho do Full) menos o esperado. Negativo é falta; positivo é sobra.",
        "Produto que vendeu depois que o inventário foi aberto mostra \"na aprovação\": a conta final sai pela hora em que você contou.",
      ],
      example:
        "Esperado 22 e contou 20: −2 (faltam 2). Contou 23: +1 (sobrou 1). Contou 22: bateu.",
    },
    {
      target: "count-filters",
      title: "Filtros",
      body: ["\"Não contados\" mostra o que ainda falta. \"Com diferença\" ajuda a recontar antes de aprovar."],
      example:
        "Terminou de contar 200 produtos e 6 não bateram? Use \"Com diferença\" e reconte só esses 6, em vez de procurar na lista inteira.",
    },
    {
      target: "count-print",
      title: "Prefere papel?",
      body: [
        "Imprima a folha para a prancheta. Ela pode ser cega, sem o esperado, para a contagem não ser influenciada.",
        "Depois digite por fornecedor, logo após contar cada parte, para a hora da contagem ficar certa.",
      ],
      example:
        "Imprima a folha do fornecedor A, conte as prateleiras dele e digite logo em seguida, antes de passar para o fornecedor B.",
    },
    {
      target: "count-finish-later",
      title: "Pode parar e voltar",
      body: [
        "A contagem salva sozinha. \"Terminar depois\" volta para a lista, e o inventário fica em andamento até você aprovar.",
      ],
      example:
        "Contou metade hoje? Aperte \"Terminar depois\" e continue amanhã de onde parou: o que já foi digitado fica guardado.",
      rule: "Enquanto ele estiver aberto, os produtos dele não entram em outro inventário.",
    },
    {
      target: "count-approve",
      title: "Aprovar",
      body: [
        "A Maipo lê as vendas do dia, mostra os ajustes finais e só grava quando você confirmar.",
        "A diferença cai no Não separado: o Depósito Flex/Agência é do Mercado Livre e não muda. Se o galpão ficar abaixo do depósito, a Maipo avisa para baixar o depósito no ML.",
      ],
      example:
        "O esperado era 30 (10 no depósito + 20 não separados) e você contou 25: o Não separado cai para 15, e o depósito continua 10. Se tivesse contado 8, menos que os 10 do depósito, a Maipo avisaria para baixar o depósito no ML.",
      rule: "Aprovado vira registro e não dá para editar. Errou? Faça um ajuste no produto.",
    },
    {
      title: "Pronto!",
      body: [
        "O recomendado é um inventário por mês. Ele também corrige as pequenas diferenças que a conta do Full pode deixar, como uma devolução que voltou direto para o Full.",
      ],
    },
  ],
} as const satisfies TutorialDefinition;
