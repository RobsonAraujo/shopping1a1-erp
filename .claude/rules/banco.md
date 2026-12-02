---
paths:
  - "prisma/**"
  - "prisma.config.ts"
  - "src/lib/**/*.ts"
  - "scripts/**"
---

# Banco de dados (Prisma + Postgres)

## Produção: o Claude nunca toca

- Migration de produção roda **sozinha** no deploy de produção da Vercel (`vercel-build` → `scripts/migrate-on-deploy.mjs` → `prisma migrate deploy`). Processo completo, backup e o que fazer quando falha: [`docs/operations/production-migrations.md`](../../docs/operations/production-migrations.md).
- O Claude não roda `prisma migrate deploy`, `migrate resolve`, `db push`, `migrate reset`, `--force-reset`, `--accept-data-loss`, `npm run db:deploy`, nem usa URL de banco que não seja `localhost`. O hook `.claude/hooks/guard-bash.mjs` bloqueia tudo isso.
- Banco local: Docker na porta 5433 (`docker compose up -d`, rodado pelo usuário). As sessões do Claude usam `DATABASE_URL` do `.env.test`.
- O sandbox bloqueia TCP com `localhost`, então `npx prisma migrate *` e `psql` estão em `sandbox.excludedCommands` e rodam fora dele (o Prisma só lê o `.env.test`; o hook continua valendo). A exceção só pega no **comando sozinho**: sem `cd … &&` e sem pipe (`| tail`). Com pipe ou `cd`, ele roda dentro do sandbox e falha com `P1001`/`Operation not permitted`.
- `psql` só para leitura (`SELECT`). Escrita no banco local é por migration ou pela aplicação.

## Criar ou alterar schema

```bash
npx prisma migrate dev --create-only --name descricao_curta   # gera a pasta com timestamp único
# revisar o SQL em prisma/migrations/<timestamp>_descricao_curta/migration.sql
npx prisma migrate dev                                         # aplica no banco local
npx prisma generate                                            # o usuário reinicia o `next dev` (o client fica em cache no globalThis)
npm run test
```

- Toda mudança de schema é uma migration versionada. **Nunca** crie a pasta de migration à mão. **(dívida)** já aconteceu de duas migrations terem o mesmo timestamp (`20261127120000_difal_collection` e `20261127120000_rotina_sales_window`).
- **Nunca edite migration que já foi aplicada** em algum banco. Correção = migration nova.
- **Expand/contract (obrigatório):** a migration roda antes do código novo entrar no ar, então precisa funcionar com o código antigo **e** com o novo. Tabela nova, coluna nullable ou com default e índice: ok no mesmo deploy. `NOT NULL` sem default, rename, mudança de tipo e drop: em dois ou mais deploys (tabela no runbook).
- **Pergunte antes** de migration destrutiva (drop, rename, mudança de tipo com perda, `DELETE`/`UPDATE` em massa) ou de índice em tabela grande.

## Modelagem

- Model de negócio novo: `organizationId String` + relação com `Organization` + `@@index([organizationId, …])` (o índice começa pelo tenant) + entrada em `TENANT_SCOPED_MODELS` (`src/lib/db/db-tenant-guard.ts`). Convenções: [`tenant-data-model.md`](../../docs/architecture/tenant-data-model.md).
- **Dinheiro e percentuais fiscais em `Decimal`**, nunca `Float` (`Float` só para coisas como a `position` fracionária do kanban). Converta para `number` só na borda (cálculo de exibição, formatação com `formatMoneyBRL`).
- **Tempo** em `DateTime` (UTC). Fuso só na exibição e nos limites de relatório, via `lib/report-timezone.ts`.
- Todo filtro ou ordenação nova em tabela grande ganha índice **na mesma migration**.

## Queries e performance

- `select` só com os campos usados. Sem `include` de relação inteira "por garantia".
- **Toda lista tem limite** (`take` + paginação ou cursor). Nunca carregue uma tabela inteira de pedidos, transações ou anúncios.
- **Nada de query dentro de loop (N+1):** busque em lote com `where: { id: { in: ids } }`, monte um `Map` e cruze em memória.
- Queries independentes em paralelo (`Promise.all`). Escrita em massa com `createMany`/`updateMany`.
- Transação longa (livro de estoque, inventário) com timeout explícito: reuse `LEDGER_TX_OPTIONS` (`src/lib/stock/ledger/stock-ledger.ts`) ou defina um igual. O padrão do Prisma (5 s) já derrubou aprovação de inventário.
- Payload grande (relatório tributário de um mês tem milhares de pedidos): agregue no servidor e mande para o client só o que a tela mostra.
- Antes de otimizar, meça (logs `[tax-report]`, tempo de query). Não otimize por palpite.

## API do Mercado Livre

- Sempre pelo cliente de `src/lib/mercadolibre/` (`api.ts`, `fetch-with-retry.ts`), que já trata retry e 429. Não faça `fetch` direto para `api.mercadolibre.com`.
- Detalhe de anúncios em lote: `/items/bulk` (o `/items?ids=` foi aposentado).
- `orders/search` limita o offset em 10.000: para períodos grandes, fatie por data.
- Limite a concorrência de chamadas paralelas (lotes); nunca dispare uma chamada por item sem limite.
- Dado do ML é entrada externa: valide o formato antes de confiar (campo opcional, tipo diferente, lista vazia).

## Scripts (`scripts/`)

- Saída de auditoria ou debug vai para `tmp/` (ignorado pelo git). Nunca commite dado real.
- Scripts que usam token real do ML (`debug-*`, `probe-*`) são rodados **pelo usuário** no terminal dele. Nas sessões do Claude, a `ENCRYPTION_KEY` é falsa e os tokens do banco não decifram.
- Script que escreve no banco: idempotente, com modo `--dry-run` por padrão, e mostra o que vai mudar antes de aplicar.
