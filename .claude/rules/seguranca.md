---
paths:
  - "src/app/api/**"
  - "src/lib/**"
  - "src/proxy.ts"
  - "src/instrumentation*.ts"
  - "next.config.ts"
---

# Segurança

A Maipo guarda tokens do Mercado Livre de cada vendedor e dados de pedidos com informações de compradores. Um vazamento entre tenants ou de token é o pior incidente possível. Estas regras não são negociáveis.

## Checklist de toda rota de API (`src/app/api/**/route.ts`)

1. **Autenticação + organização:** `const auth = await requireOrganization()`. Se `!auth.ok`, responda com o status dele (`unauthorizedResponse()`, `blockedResponse()`…). Nunca `requireAuth()` puro em rota que toca dado de negócio ou chama o ML.
2. **Validação com Zod** de tudo que vem de fora: body (`parseJsonBody(request, schema)`), query (`parseQuery(...)`; ano e mês: `parseYearMonthQuery(request.nextUrl.searchParams)`) e params da rota (`[id]`, `[mlItemId]`). Upload: `readSingleFileField(request, campo, { maxBytes, allowedExtensions })`. **(alvo)** validar o tipo do arquivo pelo conteúdo, não só pela extensão. Quando uma mensagem específica ajuda o usuário, passe `{ errorCode }` (código traduzido em `api-client-error.ts`); sem ele, o erro de validação aparece como "Confira os dados preenchidos". Rota que só recebe um id na URL busca com `{ id, organizationId }` (item 3) e não precisa de schema.
3. **Autorização do recurso (contra IDOR):** buscar por id **sempre** junto com o tenant: `where: { id, organizationId }`. Nunca confie num id ou `organizationId` vindo do client: o tenant vem só de `auth.ctx.organizationId`.
4. **Erros:** o `catch` termina em `return routeErrorResponse(error, "modulo/acao", "codigo_generico", status)`. Ele devolve a mensagem de um `UserFacingError` (erro esperado do domínio, 4xx) e, para o resto, registra com `logServerError` e responde só o código genérico. Nunca devolva `error.message` cru, stack ou resposta do ML ao client em produção. Todo código devolvido precisa de tradução em `lib/api/api-client-error.ts` (o teste `api-error-coverage` cobra).
5. **Rotas internas** (cron, admin): `authorizeBearerSecret(request, process.env.CRON_SECRET | ADMIN_SECRET)`, que compara em tempo constante. Nunca `===` em segredo.
6. **Rota pública nova** (sem login): diga na resposta que ela precisa de rate limit antes de produção. **(alvo)** rate limit em login, endpoints públicos e chamadas caras.

## Banco e SQL

- O tenant guard (`src/lib/db/db-tenant-guard.ts`) cobre queries em lote do Prisma Client. **`$queryRaw*` e `$executeRaw*` não passam por ele**: nesses, `organization_id = $1` é obrigatório.
- SQL cru só com parâmetros posicionais (`$queryRawUnsafe(sql, organizationId, year)`) ou template tag (`$queryRaw\`… ${x}\``). **Nunca** concatene ou interpole valor no texto do SQL.

## Tokens, segredos e dados pessoais

- Tokens do ML são cifrados em repouso com `app-secret-crypto.ts` (AES-256-GCM) e só existem decifrados no servidor. Nunca vão para resposta, log, Bugsink, URL logada ou Client Component.
- **Nunca logue** tokens, cookies, headers de autorização nem dados de comprador (nome, CPF/CNPJ, endereço, telefone, e-mail). Log de erro tem contexto e ids técnicos, não payload inteiro. Isso vale também para respostas do Claude e para dados lidos do banco local (que pode ser cópia de produção).
- **(dívida, prioridade 1)** `captureRequestError` em `src/lib/infra/error-tracking.ts` envia ao Bugsink os headers do request, incluindo os cookies de sessão do ML. **(alvo)** `beforeSend` removendo `cookie`/`authorization` e `sendDefaultPii: false`.
- Segredo só em variável **sem** `NEXT_PUBLIC_`. Client Component nunca lê `process.env` além de `NEXT_PUBLIC_*`.
- Módulo com acesso a banco, segredo ou token começa com `import "server-only"`, para que o build quebre se um Client Component o importar.

## O que vai para o client

- **DTO:** nunca passe um objeto Prisma inteiro para um Client Component nem para a resposta JSON. Use `select` só com os campos que a tela usa. `import type` de enums/tipos do Prisma em componente é permitido; importar `@/lib/db/db` não é (o lint bloqueia).
- `dangerouslySetInnerHTML` só para JSON-LD montado no servidor a partir de constantes (`app/page.tsx`, `app/precos/page.tsx`). Qualquer outro uso: pergunte (exigiria sanitização).

## Headers e configuração

- Headers de segurança ficam centralizados em `next.config.ts` (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`). **(alvo)** CSP e HSTS: criar ou mudar exige perguntar (a CSP precisa liberar o GTM e o Bugsink).
- O proxy (`src/proxy.ts`, o antigo `middleware.ts` do Next 15) só faz redirect otimista e refresh de sessão. **Não é autorização**: toda rota e página checa a sessão por conta própria.

## Dependências com vulnerabilidade conhecida

- **(dívida)** `next` 16.2.2 e `@sentry/nextjs` têm vulnerabilidades críticas com correção sem breaking change (`next` → 16.4.6).
- **(dívida)** `xlsx` 0.18.5 (prototype pollution e ReDoS) não tem correção no npm e lê planilhas enviadas pelo usuário (`lib/dre/reconciliation/xlsx-parser.ts`). **(alvo)** versão do CDN oficial do SheetJS ou outra biblioteca: pergunte antes.
- Dependência nova: confira `npm audit` e manutenção antes de propor.

## Sempre

- Mudança com implicação de segurança (auth, permissão, token, upload, header, dado pessoal): **diga explicitamente** na resposta final.
- Rota sensível nova tem teste do caso **negado** (sem sessão, outra organização, input inválido).
