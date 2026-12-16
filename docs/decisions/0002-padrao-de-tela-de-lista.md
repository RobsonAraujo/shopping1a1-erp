# 0002: padrão de tela de lista

- **Data:** 2026-12-16
- **Status:** aceita
- **Primeira tela:** Meus produtos (`/dashboard/produtos`)
- **Regra do dia a dia:** [`.claude/rules/ui.md`](../../.claude/rules/ui.md)

## Contexto

Meus produtos cresceu tela a tela e ficou difícil de ler: 5 botões do mesmo peso no topo, um parágrafo de 3 linhas sobre o imposto, nenhum filtro além da busca, o fornecedor escondido no formulário, 3 colunas fiscais quase sempre "Não" e 4 ícones do mesmo peso em cada linha (remover tão fácil quanto editar). As outras listas da Maipo (Lucratividade, Ações do dia, Estoque) têm o mesmo risco conforme ganham funções.

O mockup aprovado em 14/12 serviu de base. As referências do Awwwards ajudaram com princípios: filtros com contagem sempre à vista junto da lista, número à direita com `tabular-nums` e uma nota curta dizendo de onde vem o número.

## Decisão

Uma tela de lista segue esta ordem, de cima para baixo:

1. **`PageHeader`:** título, uma linha de subtítulo e as ações da página à direita. Só uma é primária (a mais comum, por último). Ações parecidas ficam juntas num `ActionMenu` ("Importar ▾"), cada item com uma linha dizendo o que faz.
2. **Nota de uma linha** sobre de onde vem um número da tabela. O texto longo fica no ícone de ajuda.
3. **Filtros numa área só:** busca, filtro por dimensão (fornecedor, fiscal) e `FilterChips` de situação com a contagem de cada um. Chip de pendência zerado some, mas o chip ligado nunca some. A contagem é por faceta: o número do chip é o que a lista mostra ao clicar nele. Com filtro ligado aparece "Limpar filtros".
4. **Tabela:** a primeira coluna diz quem é o item (miniatura, código e nome). Cor só para estado. Marcadores (fiscal etc.) aparecem só quando valem, em selo neutro. Na linha, a ação mais comum fica escrita ("Editar") e o resto vai para o "⋯". O destrutivo fica no fim, separado, dizendo o que apaga. Clicar na linha faz a ação mais comum.
5. **Lista vazia** diz por quê, com os filtros que estão valendo, e oferece limpar.
6. A situação ligada pode vir na URL (`?situacao=`), para que outras telas abram a lista já filtrada.

A regra dos filtros fica em `lib/<módulo>` como função pura, com teste. A tela só guarda o estado.

## Alternativas descartadas

- **Abas (`SegmentedTabs`) para a situação.** Abas trocam de conteúdo. Aqui a situação combina com fornecedor, fiscal e busca, então chips com `aria-pressed` descrevem melhor.
- **`@radix-ui/react-dropdown-menu` para o "⋯".** É uma dependência nova, e a versão 2.2 traz uma segunda cópia de `react-dismissable-layer`, que já deixou a interface inerte. O `ActionMenu` reaproveita o `Popover`, como os menus que já existiam.
- **Todos os botões à mostra.** Foi a opção recusada: com 5 ações no topo e 4 por linha, nada se destaca.
- **Filtros numa barra lateral.** Tira largura da tabela, que já rola na horizontal no notebook.

## Consequências

- Os 4 menus de "⋯" feitos à mão com `Popover` (`KanbanCardMenu`, `RotinaActionRow`, `RotinaStaleSalesGroup`, `HomeViewSwitcher`) devem passar para o `ActionMenu` quando forem mexidos.
- `StockPageHeader` e `CalculatorPageHeader` repetem o `PageHeader` e devem passar para ele quando forem mexidos.
- A próxima lista refeita segue este registro.
