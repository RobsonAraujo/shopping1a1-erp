# Migrations em produção

Como o schema do banco de produção (Supabase) muda, e o que fazer quando algo dá errado.

## Como funciona

Todo deploy de **produção** na Vercel roda, nesta ordem:

1. `npm install` → `postinstall` → `prisma generate`
2. `npm run vercel-build` → [`scripts/migrate-on-deploy.mjs`](../../scripts/migrate-on-deploy.mjs) → `prisma migrate deploy`
3. `next build`

- **Preview e local** pulam o passo 2. Preview nunca migra o banco.
- Se a migration **falha**, o deploy falha e o **código antigo continua no ar**.
- O CLI usa `DATABASE_URL_DIRECT_URL` (pooler do Supabase em **modo sessão**, porta 5432) quando `VERCEL_ENV=production`. O app em runtime usa `DATABASE_URL` (pooler em **modo transação**, porta 6543). Ver [`prisma.config.ts`](../../prisma.config.ts).
- A URL de produção só existe nas Environment Variables da Vercel: não fica no `.env` local nem passa pelo Claude.

O Claude **nunca** roda migration contra produção: o hook `.claude/hooks/guard-bash.mjs` bloqueia `migrate deploy`, `migrate resolve`, `db push`, `migrate reset` e URLs de banco que não sejam localhost.

## Regra de ouro: expand/contract

A migration roda **antes** do código novo entrar no ar, e durante alguns segundos o código antigo roda contra o schema novo. Toda migration precisa funcionar **com o código antigo e com o novo**.

| Mudança | Como fazer |
|---|---|
| Tabela nova, coluna nullable, coluna com `DEFAULT`, índice novo | Pode no mesmo deploy do código que usa |
| Coluna `NOT NULL` nova sem default | Deploy 1: coluna nullable + código que preenche. Backfill. Deploy 2: `SET NOT NULL` |
| Renomear coluna ou tabela | Nunca direto. Deploy 1: cria a nova e o código grava nas duas. Backfill. Deploy 2: o código lê só a nova. Deploy 3: remove a antiga |
| Remover coluna ou tabela | Só no deploy **seguinte** ao que parou de usá-la (o Prisma Client antigo ainda a referencia) |
| Mudar tipo de coluna | Igual a renomear: coluna nova, backfill e troca |
| Índice em tabela grande | Perguntar antes: `CREATE INDEX` trava escrita na tabela enquanto roda |

Na dúvida, separar em dois deploys é sempre seguro.

## Criar uma migration (local)

```bash
npx prisma migrate dev --create-only --name descricao_curta   # gera a pasta com timestamp único
# revisar o SQL gerado em prisma/migrations/<timestamp>_descricao_curta/migration.sql
npx prisma migrate dev                                         # aplica no banco local
npx prisma generate                                            # e reiniciar o `next dev`
```

- Nunca criar a pasta de migration à mão (já aconteceu de duas migrations terem o mesmo timestamp, `20261127120000_*`).
- Nunca editar uma migration que já foi aplicada em algum banco. Correção = migration nova.
- Model novo de negócio: `organizationId` + `@@index([organizationId, …])` + entrada em `TENANT_SCOPED_MODELS` ([tenant-data-model.md](../architecture/tenant-data-model.md)).

## Antes de uma migration destrutiva

Destrutiva = `DROP`, remover coluna, mudar tipo com perda, `DELETE`/`UPDATE` em massa.

1. Confirmar o backup no painel do Supabase (**Database → Backups**; PITR se o plano tiver).
2. Se não houver backup recente, fazer `pg_dump` das tabelas afetadas, no **seu** terminal, com a URL de sessão:
   ```bash
   pg_dump "<DATABASE_URL_DIRECT_URL>" --table=nome_da_tabela --data-only > tmp/backup-nome_da_tabela.sql
   ```
3. Só então fazer merge e deploy.

## Conferir depois do deploy

No log do build da Vercel, a linha do `[migrate-on-deploy]` precisa terminar em `All migrations have been successfully applied` ou `No pending migrations to apply`.

## Se a migration falhar em produção

1. **O site continua no ar com o código antigo.** Não há pressa de rollback.
2. Ler o erro no log do build da Vercel.
3. Se a migration **não chegou a aplicar nada** (erro de conexão, por exemplo): corrigir a causa e fazer redeploy.
4. Se ela **aplicou parcialmente**, o Prisma marca a migration como falha e bloqueia as próximas. No seu terminal:
   ```bash
   DATABASE_URL="<DATABASE_URL_DIRECT_URL>" npx prisma migrate status
   # desfazer à mão o que foi aplicado (SQL no Supabase SQL Editor), depois:
   DATABASE_URL="<DATABASE_URL_DIRECT_URL>" npx prisma migrate resolve --rolled-back <nome_da_migration>
   ```
   Corrigir o SQL **numa migration nova** (ou na mesma, se ela nunca terminou em nenhum banco) e fazer redeploy.
5. O Prisma não tem "down migration": desfazer algo que já foi aplicado com sucesso é sempre uma migration nova.

## Ligando pela primeira vez (uma vez só)

1. No seu terminal, ver o que está pendente em produção:
   ```bash
   DATABASE_URL="<DATABASE_URL_DIRECT_URL>" npx prisma migrate status
   ```
   O primeiro deploy depois de ligar vai aplicar **todas** de uma vez. Conferir se todas são compatíveis com o código que está no ar.
2. Vercel → Settings → Environment Variables: adicionar `DATABASE_URL_DIRECT_URL` (Supabase → Connect → Session pooler, porta 5432) **só em Production**.
3. Conferir que o `DATABASE_URL` de **Preview** não aponta para o banco de produção. Se apontar, um preview com código de outra branch lê e grava em produção. O ideal é um projeto ou branch do Supabase só para preview.
