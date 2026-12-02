# 0001: estrutura de pastas por módulo e por assunto

- **Data:** 2026-12-02
- **Status:** aceita
- **Regra do dia a dia:** [`.claude/rules/estrutura.md`](../../.claude/rules/estrutura.md)

## Contexto

Os módulos já eram separados por área (`lib/dre`, `components/stock`…), mas por dentro eram listas planas: 43 arquivos soltos em `lib/mercadolibre`, 34 em `components/marketing`, 31 em `lib/rotina`, 29 em `lib/stock`. Para saber o que andava junto, era preciso abrir os arquivos. Alguns módulos tinham um nome em `components` e outro em `lib` (`relatorio-tributario` e `tax-report`, `produtos` e `products`).

## Decisão

1. `components/` (tela) e `lib/` (regra e dados) continuam separados. O módulo tem o mesmo nome nos dois lados.
2. Dentro do módulo, os arquivos ficam em **caixas por assunto de negócio** (`billing/`, `counts/`, `reconciliation/`), não por tipo técnico (`modals/`, `utils/`).
3. Na raiz do módulo fica a entrada e o que várias caixas usam.
4. Sem barrel `index.ts`: o import aponta para o arquivo.
5. `src/app` só tem roteamento, porque lá a pasta é a URL.

A reorganização moveu 466 arquivos e mudou só caminhos: os nomes dos arquivos e o código ficaram iguais.

## Alternativas descartadas

- **`src/features/<módulo>/{components,lib,hooks}`.** Junta tela e regra, mas move quase tudo. As regras de lint (componente não acessa o banco), os scripts de teste e as regras em `.claude/rules` dependem da separação `components`/`lib`. O ganho seria isolar os módulos, e aqui eles se usam muito: `lib/pricing/financial-margin.ts` tem mais de 100 arquivos que o importam.
- **Código da tela dentro de `src/app`.** O Next permite, mas misturaria rota e componente, e várias peças são usadas por mais de uma rota.
- **Um `index.ts` por caixa, reexportando tudo.** Encurta o import, mas esconde import circular e pode levar código a mais para o navegador.
- **Encurtar os nomes** (`stock/counts/approval.ts`). Nome repetido entre módulos atrapalha a busca por arquivo, e o diff deixaria de ser só de caminho.

## Consequências

- Arquivo novo entra numa caixa. Se nenhuma serve, vale o passo a passo da regra.
- Branch aberta antes da mudança tem conflito de caminho no merge.

## Referências

- [Next.js: project structure](https://nextjs.org/docs/app/getting-started/project-structure)
- [Package by feature](https://dzone.com/articles/package-by-feature-is-demanded)
- [Bulletproof React: project structure](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md)
- [Please stop using barrel files](https://tkdodo.eu/blog/please-stop-using-barrel-files)
