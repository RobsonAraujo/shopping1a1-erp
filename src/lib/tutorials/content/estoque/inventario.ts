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
        "Digite o que encontrou logo depois de contar. A hora fica marcada embaixo (\"às 14:32\"): é a hora em que o produto congela.",
        "Em branco é \"não contado\", diferente de 0, e não ajusta nada. Enter pula para o próximo.",
      ],
      rule: "Para recontar, apague e digite de novo: a hora muda. Corrigir um número digitado errado mantém a hora.",
    },
    {
      target: "count-col-transit",
      title: "A caminho do Full",
      body: [
        "Já despachou mercadoria para o Full e o Mercado Livre ainda não recebeu? Informe aqui quantas unidades estão a caminho (o ML mostra em \"A caminho\").",
        "Elas já saíram da prateleira, mas continuam no galpão até o Full receber.",
      ],
      example: "Contou 30 e há 50 a caminho do Full: 30 + 50 = 80, igual ao esperado.",
      rule: "Sem isso, essas unidades sairiam duas vezes: no inventário e de novo quando o Full receber.",
    },
    {
      target: "count-col-diff",
      title: "Diferença",
      body: [
        "Contado (mais o que está a caminho do Full) menos o esperado. Negativo é falta; positivo é sobra.",
        "Produto que vendeu depois que o inventário foi aberto mostra \"na aprovação\": a conta final sai pela hora em que você contou.",
      ],
    },
    {
      target: "count-filters",
      title: "Filtros",
      body: ["\"Não contados\" mostra o que ainda falta. \"Com diferença\" ajuda a recontar antes de aprovar."],
    },
    {
      target: "count-print",
      title: "Prefere papel?",
      body: [
        "Imprima a folha para a prancheta. Ela pode ser cega, sem o esperado, para a contagem não ser influenciada.",
        "Depois digite por fornecedor, logo após contar cada parte, para a hora da contagem ficar certa.",
      ],
    },
    {
      target: "count-finish-later",
      title: "Pode parar e voltar",
      body: [
        "A contagem salva sozinha. \"Terminar depois\" volta para a lista, e o inventário fica em andamento até você aprovar.",
      ],
      rule: "Enquanto ele estiver aberto, os produtos dele não entram em outro inventário.",
    },
    {
      target: "count-approve",
      title: "Aprovar",
      body: [
        "A Maipo lê as vendas do dia, mostra os ajustes finais e só grava quando você confirmar.",
        "A diferença cai no Não separado: o Depósito Flex/Agência é do Mercado Livre e não muda. Se o galpão ficar abaixo do depósito, a Maipo avisa para baixar o depósito no ML.",
      ],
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
