import { STOCK_NUMBERS } from "@/lib/stock/stock-labels";
import type { TutorialDefinition } from "@/lib/tutorials/tutorial-types";

/**
 * Tour da Posição do Estoque (`/dashboard/inventory`): os números, o que a
 * Maipo faz sozinha (vendas, Full, Desfazer) e o que fica com você.
 * Âncoras `data-tour` em `src/components/stock/` e `inventory/page.tsx`.
 */
export const estoquePosicao = {
  key: "estoque-posicao",
  version: 1,
  path: "/dashboard/inventory",
  title: "Como funciona o Estoque",
  replayHint: "Para rever, clique no {ajuda} ao lado do título Estoque.",
  steps: [
    {
      title: "Bem-vindo ao novo Estoque",
      body: [
        "Aqui você vê, produto por produto, quanto tem no galpão e no Full, e quanto isso vale.",
        "Em poucos minutos você entende o que a Maipo faz sozinha e o que fica com você. Dá para sair quando quiser e rever depois no {ajuda} ao lado do título Estoque.",
      ],
    },
    {
      section: "Os números",
      target: "stock-kpi-own",
      title: STOCK_NUMBERS.own.label,
      body: [
        "Tudo que está fisicamente com você: o separado para o Depósito Flex/Agência mais o que ainda não foi separado.",
        "É o livro da Maipo: só muda com entradas, vendas que saem do galpão, saídas e ajustes.",
      ],
      example: "30 no galpão = 10 separados no depósito + 20 não separados.",
    },
    {
      section: "Os números",
      target: "stock-kpi-full",
      title: "No Full",
      body: [
        "O que está nos armazéns do Mercado Livre, inclusive o que ainda está andando de um armazém para outro.",
        "As vendas Full saem de lá: não mexem no seu galpão.",
      ],
    },
    {
      section: "Os números",
      target: ["stock-col-unseparated", "stock-card-numbers"],
      title: STOCK_NUMBERS.unseparated.label,
      body: [
        "O Total no galpão menos o Depósito Flex/Agência. Ninguém digita: é conta.",
        "Quando você separa mercadoria para o depósito no Mercado Livre, o Não separado cai sozinho.",
      ],
      example: "30 no galpão − 10 no depósito = 20 não separados.",
      rule: "Ficou negativo? O Mercado Livre está anunciando no depósito mais do que existe no galpão. Baixe o depósito no ML ou registre a entrada que faltou.",
    },
    {
      section: "Os números",
      target: ["stock-col-deposit", "stock-card-numbers"],
      title: STOCK_NUMBERS.deposit.label,
      body: [
        "O \"estoque no depósito\" que o Mercado Livre mostra: o que está separado para vender por Flex, Agência e Coleta.",
        "A Maipo só lê esse número. Quem muda é você, no Mercado Livre, e o ML desconta sozinho a cada venda.",
      ],
    },
    {
      section: "Os números",
      target: ["stock-col-full", "stock-card-numbers"],
      title: "Full e Total",
      body: [
        "Full: tudo que está com o Mercado Livre. Embaixo do número, o que já está à venda.",
        "Total: Total no galpão + Full. É tudo que você tem para vender, onde quer que esteja.",
      ],
      example: "30 no galpão + 40 no Full = 70 no total.",
    },
    {
      section: "A Maipo faz sozinha",
      target: "stock-sync",
      title: "As vendas baixam sozinhas",
      body: [
        "Toda venda, de todos os canais, baixa sozinha enquanto alguém usa a Maipo, no máximo a cada 10 minutos. Venda cancelada antes do envio volta sozinha.",
        "Quer ver na hora? Use \"Sincronizar agora\".",
      ],
      rule: "Se ninguém abrir a Maipo por uns dias, nada se perde: a próxima leitura pega tudo desde a última.",
    },
    {
      section: "A Maipo faz sozinha",
      target: ["stock-col-full", "stock-kpi-full"],
      title: "O Full baixa o galpão sozinho",
      body: [
        "Mandou mercadoria para o Full? Não precisa registrar nada. Quando o Mercado Livre recebe, a Maipo tira do galpão sozinha.",
        "Como ela sabe: compara o Full com a leitura anterior. O que subiu além do que as vendas explicam só pode ter vindo do seu galpão.",
      ],
      example:
        "O Full tinha 100. Desde então, 20 vendas Full: sem nada chegar, teria 80. O ML mostra 130, então chegaram 50, e o galpão cai 50.",
      rule: "Antes de baixar, a Maipo lê o Full de novo para confirmar. Se o Full cair, o galpão nunca cai junto.",
    },
    {
      section: "A Maipo faz sozinha",
      target: "stock-tab-movimentacoes",
      title: "Onde ver e como desfazer",
      body: [
        "Na aba Movimentações (o extrato), cada entrada automática aparece como \"Entrou no Full\", com a conta escrita.",
        "Se uma entrada não veio do seu galpão, clique em Desfazer na linha: as unidades voltam para o Total no galpão.",
      ],
      example:
        "Um cliente devolveu 1 unidade e ela voltou direto para o Full. A conta viu o Full subir e baixou 1 do galpão. Desfazer corrige.",
      rule: "Desfazer só existe nas entradas automáticas, e uma vez por entrada.",
    },
    {
      section: "Você faz",
      target: "stock-entry-button",
      title: "Registrar entrada",
      body: [
        "O lançamento do dia a dia: quando a mercadoria chega no galpão, registre os produtos, a quantidade e, se mudou, o custo da nota.",
        "O custo atual já vem preenchido.",
      ],
      rule: "Custo novo só passa a valer quando o estoque no custo antigo acaba (o primeiro que entra é o primeiro que sai). Na troca, a Maipo atualiza o cadastro e registra o nivelamento no DRE sozinha.",
    },
    {
      section: "Você faz",
      target: "stock-exit-button",
      title: "Registrar saída",
      body: [
        "Para perda, avaria, brinde, uso interno ou devolução ao fornecedor: a mercadoria sai do estoque de vez, com o custo do lote vigente.",
        "Envio ao Full não entra aqui: esse a Maipo faz sozinha.",
      ],
    },
    {
      section: "Você faz",
      target: ["stock-row", "stock-card"],
      title: "Abra um produto",
      body: [
        "Clique na linha para ver os lotes de custo, as últimas movimentações e as ações do produto.",
        "Lá dá para ajustar o saldo (com motivo) e definir o prazo de compra, que o Compras usa para dizer até quando comprar.",
      ],
      rule: "Voltou do Full: quando uma retirada do Full chega de volta no galpão, abra o produto e use \"Voltou do Full\". É o único movimento do Full que você registra.",
    },
    {
      section: "Você faz",
      target: ["stock-reviews", "stock-kpi-attention"],
      title: "Precisa de você",
      body: [
        "Aqui aparecem as pendências que só você resolve.",
        "Venda sem produto: um anúncio que a Maipo ainda não conhece. Você liga ao produto certo e a venda baixa.",
        "Devolução a conferir: venda cancelada depois do envio ou devolvida. Você diz se voltou boa (volta para o estoque), avariada ou não voltou.",
      ],
      rule: "Numa devolução, nada volta para o estoque sozinho: alguém precisa ver o produto.",
    },
    {
      section: "Você faz",
      target: "stock-tab-inventario",
      title: "Inventário, uma vez por mês",
      body: [
        "Você conta o galpão, digita o que encontrou e aprova: a Maipo corrige o estoque.",
        "Cada produto congela na hora em que você digita a contagem dele, então dá para contar com o dia andando. Na primeira contagem, um tour curto mostra o passo a passo.",
      ],
    },
    {
      section: "Ajuda",
      target: "stock-guide",
      title: "Ficou com dúvida?",
      body: ["Este ícone abre o guia com todas as regras do estoque. Por lá também dá para refazer este tour."],
    },
    {
      title: "Pronto!",
      body: [
        "Resumo: a Maipo baixa as vendas e o que chega ao Full. Você registra as entradas de mercadoria, as saídas por perda ou brinde, e faz o inventário uma vez por mês.",
      ],
    },
  ],
} as const satisfies TutorialDefinition;
