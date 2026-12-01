# Débito técnico

O que ficou para depois, em ordem de prioridade. É o lugar único para isso: as marcações **(dívida)** das regras (`AGENTS.md`, `.claude/rules/`) apontam para cá.

**Como usar**
- **P0** corrigir já · **P1** próximo ciclo · **P2** quando houver folga · **P3** só quando mexer no lugar.
- **Quando:** "agora" é uma tarefa própria; "ao mexer" é fazer junto com outra mudança que já toque aquele arquivo ou tela, sem refatorar por conta própria.
- ⚠️ = toca o núcleo financeiro: segue o protocolo de [`.claude/rules/nucleo-financeiro.md`](../.claude/rules/nucleo-financeiro.md) (antes × depois, aprovação explícita, `npm run test:core` antes e depois).
- Achou dívida nova fora do escopo da tarefa? Aponte na resposta e registre aqui. Item resolvido sai do arquivo; o histórico fica no git.
- As divergências de regra de negócio (`DIV-01` a `DIV-32`) **não** ficam aqui: estão em [`CORE_BUSINESS_RULES.md`](CORE_BUSINESS_RULES.md) e dependem de decisão do produto, não de código.

## Segurança e infraestrutura

| P | Item | Onde | Quando |
|---|---|---|---|
| P0 | O Bugsink recebe os cookies de sessão do Mercado Livre junto com os erros de request. Correção: `beforeSend` removendo `cookie`/`authorization` e `sendDefaultPii: false` | `src/lib/infra/error-tracking.ts` (`captureRequestError`) | agora |
| P0 | `next` 16.2.2 e `@sentry/nextjs` com vulnerabilidades críticas (`npm audit`). Correção sem breaking change: `next` → 16.4.6 e `@sentry/nextjs` na versão corrigida | `package.json` | agora |
| P1 | `xlsx` 0.18.5 (prototype pollution e ReDoS) sem correção no npm, lendo a planilha que o usuário envia. Trocar pela versão do CDN oficial do SheetJS ou por outra biblioteca (dependência: perguntar antes). ⚠️ DRE-04 | `src/lib/dre/reconciliation/xlsx-parser.ts`, exportações `export-*` | agora |
| P1 | Trocar o `ENCRYPTION_KEY` sem deslogar os vendedores: formato `v2` com a chave nova, leitura que ainda aceita a antiga e script para recifrar os tokens | `src/lib/infra/app-secret-crypto.ts`, `src/lib/mercadolibre/persist-seller-tokens.ts` | agora |
| P1 | CI no GitHub Actions rodando `lint`, `tsc`, `test`, `test:dom` e `test:core` em todo PR (o `.env.test` já permite). Protege as regras de negócio sem depender de ninguém lembrar | `.github/workflows/` | agora |
| P1 | Banco separado para o ambiente Preview da Vercel (hoje um preview pode apontar para o banco de produção) | Vercel + Supabase | agora |
| P2 | `.cursorignore` para a IA do Cursor não ler o `.env` (o sandbox só protege contra o Claude Code) | raiz do projeto | agora |
| P2 | CSP e HSTS centralizados, liberando GTM e Bugsink | `next.config.ts` | agora |
| P2 | Rate limit em endpoints públicos e caros (login, rotas que chamam o ML em lote) | `src/app/api/**` | agora |
| P2 | `src/lib/infra/env.ts` validando as variáveis com Zod; hoje 15 arquivos leem `process.env` direto | `src/lib/**` | ao mexer |
| P2 | Corrida no refresh de sessão: duas abas renovando o token ao mesmo tempo. Investigar antes de mexer | `src/proxy.ts`, `/api/auth/mercadolibre/refresh` | agora |
| P3 | `overrides` (correção manual de UF por pedido) no POST do Tributário não tem nenhum consumidor: remover a entrada. ⚠️ TRI-10 / DIV-03 | `src/lib/tax-report/monthly-tax-request.ts` | agora |
| P3 | O Claude não consegue rodar `npm run build` no sandbox: o `next/font` baixa as fontes do Google. Liberar `fonts.googleapis.com` e `fonts.gstatic.com` no sandbox, ou servir a Geist localmente | `.claude/settings.json` ou `src/app/layout.tsx` | agora |

## Design system

| P | Item | Onde | Quando |
|---|---|---|---|
| P2 | `ui/confirm-dialog`: cerca de 19 componentes montam a mesma confirmação com `AlertDialog` à mão | `src/components/**` | agora |
| P2 | `ui/nav-drawer` comum aos dois menus mobile, que importam Radix direto (exceção no lint) | `MobileDashboardMenu.tsx`, `MarketingMobileNav.tsx`, `eslint.config.mjs` | agora |
| P3 | `ui/table` via `npx shadcn@4.23.0 add table`: 29 arquivos com `<table>` cru. Nas tabelas novas e ao mexer | `src/components/**` | ao mexer |
| P3 | ~500 classes de paleta crua do Tailwind e hex em 17 arquivos → tokens de `globals.css` e `tone.ts` | `src/components/**` | ao redesenhar a tela |
| P3 | ~2.968 classes no formato `bg-[var(--x)]` → forma curta (`bg-primary`). Nunca em massa | `src/components/**` | ao mexer |
| P3 | Tokens sem uso no `globals.css` (`--brand`, `--surface-muted`, `--text-muted`): confirmar e remover | `src/app/globals.css` | agora |

## Código

| P | Item | Onde | Quando |
|---|---|---|---|
| P2 | ~18 componentes buscam dados com `useEffect` + `fetch` próprio → `useApiResource` / `useWidgetFetch`. Cada um tem um comportamento a preservar (abortar, refazer a busca) | `src/components/**` | ao mexer |
| P2 | Rotas grandes com regra de negócio dentro → mover para `lib/` | `reports/catalog-competition/items/[itemId]` (445 linhas), `reports/monthly-tax` ⚠️, `products/[mlItemId]` (272) | ao mexer |
| P3 | `routeErrorResponse` em todos os `catch` de rota (hoje só 9 usam; as outras já registram o erro, mas repetem o padrão à mão) | `src/app/api/**` | ao mexer |
| P3 | Arquivos grandes: extrair a parte nova, não aumentar | `DreYearTable.tsx` (~2990 ⚠️), `ProductsClient.tsx` (~1620), `InventoryHistoryReportEditor.tsx` (~1450), `DreClient.tsx` (~1070 ⚠️), `RotinaPriceSimulator.tsx` (~940 ⚠️), `MonthlyTaxReportClient.tsx` (~900 ⚠️) | ao mexer |
| P3 | Cópias locais de `round2` na Lucratividade → `roundMoney`. Provar resultado idêntico com `test:core`. ⚠️ BASE-01 | `lucratividade/margin-summary.ts`, `sales-mix.ts`, `product-groups.ts` | ao mexer |
| P3 | Três lugares testam `name === "AbortError"` à mão → `isAbortError` (`lib/api/api-client-error.ts`) | `use-dre-tax-actions.ts`, `use-dre-sync.ts`, `use-home-widget-data.ts` | ao mexer |
| P3 | Datas com hora ou mês por extenso formatadas à mão em alguns componentes → função em `lib/format-date.ts` | `src/components/**` | ao mexer |

## Fora do código (pendências do responsável)

- Rotacionar o secret do app do Mercado Livre e o `CRON_SECRET`; apagar as `VAPID_*` (não são usadas).
- Vercel: `DATABASE_URL_DIRECT_URL` só em Production e `prisma migrate status` contra produção antes do primeiro deploy com migration automática ([production-migrations.md](operations/production-migrations.md)).

## De propósito, fora da lista

- **Reinstalar `src/components/ui` com o shadcn 4:** os componentes já são shadcn (geração anterior) adaptados à Maipo. Trocar só mudaria a aparência, sem ganho.
