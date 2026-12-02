---
paths:
  - "src/lib/**"
  - "src/components/**"
  - "src/hooks/**"
---

# Estrutura de pastas

O porquê e as alternativas descartadas: [`docs/decisions/0001-estrutura-de-pastas.md`](../../docs/decisions/0001-estrutura-de-pastas.md).

```
src/
  app/                     só roteamento (a pasta é a URL)
  lib/<módulo>/<assunto>/         regra de negócio e dados
  components/<módulo>/<assunto>/  tela
  components/ui/           primitivos do design system (plano, padrão shadcn)
  components/shared/<assunto>/    peça de produto usada por 2 ou mais módulos
  hooks/                   hook genérico, sem módulo dono
  config/                  limites e constantes de negócio
```

## Regras

1. **O módulo tem o mesmo nome em `lib` e em `components`:** `lib/tax-report` e `components/tax-report`.
2. **Caixa é assunto de negócio, não tipo de arquivo.** Certo: `counts/`, `billing/`, `cost-leveling/`. Errado: `modals/`, `utils/`, `helpers/`, `misc/`.
3. **Quando criar caixas:** o módulo passou de uns 10 arquivos soltos, ou tem dois assuntos claros. Módulo pequeno fica plano.
4. **Caixa tem pelo menos 2 arquivos.** Um arquivo sozinho fica na raiz do módulo.
5. **Na raiz do módulo** fica só a entrada (`DreClient.tsx`), o `README.md` e o que várias caixas usam (`types.ts`, `stock-format.ts`).
6. **Mesmo assunto, mesmo nome de caixa** nos dois lados: `lib/stock/counts` e `components/stock/counts`.
7. **No máximo 2 níveis abaixo do módulo.** Precisou de mais? O assunto provavelmente é um módulo.
8. **Hook de um módulo mora no módulo:** na caixa do assunto (`dre/sync/use-dre-sync.ts`) ou em `<módulo>/hooks/` quando serve a várias caixas.
9. **Teste em `__tests__/` dentro da mesma caixa** do código. Teste `.test.tsx` só roda em `src/components` e `src/hooks` (`npm run test:dom`): em `src/lib` ele não roda e ninguém avisa.
10. **Sem barrel:** nada de `index.ts` que só reexporta. Importe o arquivo direto, com `@/`. As pastas `*-table/index.tsx` não são barrel: são o componente que escolhe entre desktop e celular.
11. **O nome do arquivo continua completo** dentro da caixa (`stock/counts/stock-count-approval.ts`), para ser achado pela busca.

## Onde coloco um arquivo novo?

1. É rota? `src/app`, fino. A lógica vai para `lib`.
2. É tela ou regra? `components/<módulo>` ou `lib/<módulo>`.
3. Já existe uma caixa do assunto, deste lado ou do outro? Use a caixa, com o mesmo nome.
4. Não existe, e há 2 ou mais arquivos do assunto, contando os que já estão soltos? Crie a caixa e mova os antigos junto.
5. Nenhum dos casos? Raiz do módulo.
6. Outro módulo vai usar? Se tem dono claro, fica no dono. Se não tem, `components/shared/<assunto>` ou `lib/<assunto>`.

Ao mover um arquivo, use `git mv`, mova o teste junto e atualize os caminhos citados em README, docs, `.claude/rules`, `AGENTS.md` e `eslint.config.mjs`.

## Exceções conhecidas

- `components/operacoes-full` (kanban do Full) e `components/compras` usam a regra de `lib/compras`.
- `rotina` é o módulo da tela "Ações do dia". O nome ficou por causa das rotas de API e das tabelas.
- `stock` é o estoque automático; `inventory` é só o fechamento mensal (Histórico).
- **(dívida)** testes `.test.tsx` de código de `lib` em `components/home/__tests__` (`dashboard-preferences-*`, `drag-preview`), por causa da regra 9.
