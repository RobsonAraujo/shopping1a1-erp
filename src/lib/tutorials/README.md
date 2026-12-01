# Tutoriais guiados (tours)

Tours dentro da aplicação: a tela escurece, a parte explicada fica em destaque e um cartão diz o que ela é, o que fazer e as regras. Em palavras simples, para quem nunca usou a Maipo.

## Quando fazer

- **Só em mudança grande:** tela nova, ou regra que muda o jeito de usar. Ao terminar uma feature grande, o Claude pergunta se quer um tutorial (AGENTS.md › Fluxo de trabalho, item 8).
- **Tela que já tem tour mudou muito:** suba a `version` do tutorial. Todo mundo vê de novo, uma vez. Ajuste de texto não sobe a versão.

## Como funciona

| Peça | Onde | O que faz |
|---|---|---|
| Conteúdo | `content/<feature>/<tela>.ts` | Os passos (texto puro), numa pasta por feature, registrados em `tutorial-registry.ts` |
| Âncoras | `data-tour="…"` nos componentes | O passo aponta para elas. Numa lista, vale a primeira visível; sem alvo, ou nenhum visível, o cartão fica no centro |
| Começar sozinho | `TutorialAutoStart` na página | Começa se o login ainda não viu esta versão (e não resolveu nesta visita), ou na hora com `?tour=<chave>` |
| Mostrar | `TutorialHost` no layout do dashboard + `TutorialTour` | Um tour por vez; posição do cartão em `tutorial-placement.ts` (puro) |
| Visto | `TutorialView` (banco) via `POST /api/tutorials/views` | Por login: organização + conta do ML + chave + versão |

**Fim do tour (concluir ou pular):** o mesmo login costuma ser usado por várias pessoas da empresa, então a pessoa escolhe:

- **Pode sumir:** grava como visto (`completed` ou `skipped`). Não volta sozinho.
- **Mostrar de novo na próxima vez:** não grava. Volta na próxima visita, mas não insiste na mesma sessão do navegador (marcador em `sessionStorage`).
- **Copiar link do tutorial:** `?tour=<chave>` na página atual. Quem abrir logado vê o tour na hora, mesmo que o login já tenha visto. O link não dá acesso a nada: o dashboard já exige login.

**Rever:** `useReplayTutorial()` num botão "Fazer o tour" (navega até a página do tour se precisar), ou `startTutorial(chave)` na própria página.

## Organização das pastas

- **Uma pasta por feature em `content/`**: `content/estoque/` hoje; o DRE, quando tiver tour, vai em `content/dre/`. Dentro dela, um arquivo por tela (`posicao.ts`, `inventario.ts`).
- O resto de `src/lib/tutorials/` (tipos, registro, posição do cartão, banco) e `src/components/tutorials/` (o tour na tela) é o motor comum: não muda por feature.
- As âncoras `data-tour` ficam nos componentes da própria feature (`src/components/stock/…`).

## Criar um tutorial

1. Crie `content/<feature>/<tela>.ts` (a pasta da feature, se ainda não existir) com `key`, `version: 1`, `path` (ou `null` em rota com id), `title`, `replayHint` (onde rever) e `steps`. A `key` leva a feature na frente (`estoque-posicao`, `dre-…`).
2. O primeiro e o último passo ficam sem alvo: boas-vindas e encerramento, no centro.
3. Ponha `data-tour` nos componentes, em `kebab-case` com o prefixo da área (`stock-…`, `count-…`). Para o celular, dê uma alternativa na lista de alvos.
4. Registre em `TUTORIALS` (`tutorial-registry.ts`).
5. Na página (Server Component), carregue `loadSeenTutorialVersion(...)` e renderize `<TutorialAutoStart tutorialKey seenVersion />` dentro de `<Suspense>`, depois que os dados da tela carregaram.
6. Ponha o botão de rever no lugar de ajuda da tela.
7. O teste de integridade (`__tests__/tutorial-registry.test.ts`) passa a cobrir o conteúdo novo sozinho.

## Escrever os passos

- Frases curtas, com as palavras do vendedor, sem jargão. Diga o número que a pessoa deve esperar e por quê.
- `example` com números de verdade; `rule` para a regra que muda o comportamento.
- **Ícones no meio da frase:** não escreva "o ? ao lado do título". Escreva `{ajuda}` (ícone de ajuda) ou `{tour}` (ícone do tour), e o cartão desenha o ícone com a cara do botão de verdade (`tutorial-text.ts`). Vale no texto, em `example`, `rule` e `replayHint`. Marcador desconhecido quebra o teste de conteúdo; ícone novo entra em `TUTORIAL_ICON_NAMES` e em `TutorialText.tsx`.
- Nomes de números vêm da fonte (no estoque, `STOCK_NUMBERS` em `stock-labels.ts`).

## Tours existentes

| Chave | Arquivo | Tela | Versão | Rever |
|---|---|---|---|---|
| `estoque-posicao` | `content/estoque/posicao.ts` | Posição do Estoque (`/dashboard/inventory`) | 1 | "?" ao lado do título → "Fazer o tour guiado" |
| `estoque-inventario` | `content/estoque/inventario.ts` | Contagem do inventário | 1 | "Ver o tour" no topo da contagem |
