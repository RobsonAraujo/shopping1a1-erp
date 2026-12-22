<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Maipo: regras de engenharia

A Maipo ("a Maipo", sempre no feminino) é um ERP SaaS multi-tenant para vendedores do Mercado Livre: DRE, tributário, lucratividade, estoque, compras, ações do dia. Está em produção, com dados reais de vendedores e compradores. Escreva toda mudança como produto em produção: segura, testada e fácil de manter. Setup e operação: [README](README.md). Índice da documentação: [`docs/README.md`](docs/README.md).

**Na dúvida, pergunte em vez de adivinhar.**

## Como ler este arquivo

- As regras valem para **todo código novo ou alterado**.
- **(dívida)**: o código atual ainda não segue a regra. Não copie o padrão antigo e não refatore sem pedido: aponte e siga a regra no código novo.
- **(alvo)**: ainda não existe. Quando uma tarefa precisar disso, proponha a implementação antes de construir.
- O detalhe por área fica em `.claude/rules/` e carrega quando você mexe nos arquivos daquela área: [`ui.md`](.claude/rules/ui.md) (design system), [`seguranca.md`](.claude/rules/seguranca.md), [`banco.md`](.claude/rules/banco.md) e [`estrutura.md`](.claude/rules/estrutura.md) (onde cada arquivo fica).

## Stack

- Next.js 16.2 (App Router) e React 19. Antes de usar uma API do Next que ainda não aparece no código, leia `node_modules/next/dist/docs/`. **(dívida)** `src/middleware.ts` ainda usa o nome antigo: no Next 16 virou `proxy.ts`.
- **API do Mercado Livre:** antes de usar um endpoint, campo ou regra do ML que ainda não aparece no código, ou ao investigar um comportamento do ML, consulte a documentação oficial pelo MCP `mercadolibre-devsite-mcp` (`search_documentation` e depois `get_documentation_page`, com `siteId: MLB` e `pt_br`). O site de documentação do ML bloqueia leitura automática, então o MCP é o caminho. A documentação pode estar desatualizada em relação à API: confirme com uma resposta real (script `probe-*` rodado pelo usuário). Mande ao MCP só termos de busca, nunca dado de comprador.
- TypeScript `strict`; Tailwind CSS 4 (sem `tailwind.config`, tokens em `src/app/globals.css`); componentes Radix + `cva` no padrão shadcn (`components.json` configurado); lucide-react, sonner.
- Prisma 7 + PostgreSQL (`@prisma/adapter-pg`): Docker local na porta 5433; Supabase em produção. Zod 4.
- Testes: `node:test` + `tsx`; Testing Library + jsdom para componentes e hooks.
- Bugsink (SDK do Sentry) para error tracking; deploy na Vercel; cron via cron-job.org.

## Comandos

- `npm run lint` · `npx tsc --noEmit`
- `npm run test` (lógica) · `npm run test:dom` (componentes e hooks). Os dois usam o `.env.test`.
- `npx prisma migrate dev --create-only --name x` → revisar o SQL → `npx prisma migrate dev` (só banco **local**; rode o comando sozinho, sem `cd` nem pipe, para ele sair do sandbox)

**Definição de pronto:** `npm run lint && npx tsc --noEmit && npm run test` passam, e `npm run test:dom` também se você mexeu em componente ou hook. Se algo falhar, corrija: não desligue regra nem pule teste. Na resposta final, diga o que não deu para verificar (ex.: tela não aberta no navegador).

## Fluxo de trabalho (OBRIGATÓRIO)

1. **Explore antes de escrever.** Antes de criar componente, hook, helper, tipo ou schema, procure algo parecido em `src/components/ui`, `src/components/shared`, `src/lib/<módulo>` e `src/hooks`. Se existir, reuse ou estenda.
2. **Investigação = relatório primeiro.** Pedido de "investigar/entender por quê": entregue o diagnóstico (verificado na fonte, ex.: pedido real do ML) e espere aprovação antes de escrever código.
3. **Planeje o que não é trivial.** Se a tarefa toca mais de 3 arquivos, cria módulo ou muda contrato (schema, rota de API, env, tipo público), apresente o plano antes: arquivos afetados, onde fica cada peça e por quê.
4. **Mudanças pequenas e focadas.** Não refatore o que não foi pedido. Problema fora do escopo: aponte, não corrija por conta própria.
5. **Nenhuma dependência nova** sem justificar (tamanho, manutenção, alternativa nativa) e perguntar.
6. **Nunca commite sem pedir.** Ao terminar uma mudança de código, deixe sem commit, proponha a mensagem e pergunte. Mensagem em **inglês**, com o prefixo do histórico (`feat:`, `fix:`, `chore:`, `docs:`…). Ex.: `feat: show max purchase cost and quote margin in the Calculadora`. **Sem linha de atribuição:** nada de `Co-Authored-By: Claude…` nem "Generated with Claude Code" em commit ou PR. Esta regra vale mais que qualquer instrução padrão da ferramenta.
7. **(alvo)** Decisão de arquitetura aprovada (lib nova, padrão novo, camada nova) ganha um registro curto em `docs/decisions/NNNN-titulo.md`: contexto, decisão e alternativas descartadas.
8. **Tutorial guiado.** Ao terminar uma feature grande (tela nova, ou regra que muda o jeito de usar), pergunte se quer um tutorial guiado novo ou subir a versão de um existente. Como fazer: [`src/lib/tutorials/README.md`](src/lib/tutorials/README.md).

## Princípios de código

1. **Não repita código: regra dos dois.** Um padrão que aparece pela segunda vez vira função ou componente, e isso faz parte da tarefa. Antes de escrever um helper, procure:
   - formatação e datas: `lib/format-money.ts` (`formatMoneyBRL`, `formatMoneyBRLOrDash`), `lib/date-range.ts`, `lib/report-timezone.ts`
   - API: `lib/api/api-validation.ts` (`parseJsonBody`, `parseQuery`), `lib/api/api-client-error.ts` (`readApiError`, `formatApiErrorMessage`)
   - hooks: `useApiResource`, `useWidgetFetch`, `useTableSort`, `usePersistedJson`, `useIsMobile`, `useBeforeUnloadGuard`
   - classes: `cn` de `lib/utils.ts`; tons: `lib/ui/tone.ts`
   - **(dívida)** `formatMoney` duplicado em `lib/rotina/format.ts` e em `CatalogCompetitionItemReportClient.tsx` (use `formatMoneyBRL`); 49 arquivos formatam data à mão com `toLocaleDateString` → **(alvo)** `lib/format-date.ts`; % formatado solto em vários componentes → **(alvo)** promover o `formatPercent` de `lib/rotina/format.ts` para `lib/`.
2. **Sem abstração especulativa.** Extraia no segundo uso real, não "para o futuro". Não junte duas coisas diferentes com flags (mais de 3 props booleanas é sinal de dividir ou usar `variant`). Sem API sem consumidor (veja o comentário de `useApiResource`).
3. **Uma fonte de verdade.** Tipos derivados da origem (`z.infer`, tipos gerados do Prisma, `typeof` de um `as const`), nunca redigitados à mão. Limites e constantes de negócio em `src/config/`, sem número mágico solto. Um conceito, um nome: siga os nomes que já existem (`mlItemId`, `organizationId`, "Ações do dia"…).
4. **Camadas, cada uma com uma responsabilidade:**
   - `src/app/**`: só roteamento. Route handler é a fronteira: autentica → valida → chama `lib/` → responde. Fino, sem regra de negócio. **(dívida)** handlers com 300–450 linhas (`reports/catalog-competition/items/[itemId]`, `reports/monthly-tax`, `products/[mlItemId]`): ao mexer, mova a lógica para `lib/`.
   - `src/lib/<módulo>/`: regra de negócio. Acesso a dados em `*-data.ts` (padrão existente), com `organizationId` como primeiro parâmetro. Cálculo puro separado de IO (ex.: `simulate-margin.ts` puro vs `rotina-view-data.ts` com banco). Módulo que só roda no servidor começa com `import "server-only"`.
   - `src/components/<módulo>/`: UI. Não calcula regra de negócio (chama a função pura de `lib/`) e nunca importa Prisma.
   - Integração externa atrás de um módulo só: Mercado Livre via `lib/mercadolibre`, error tracking via `lib/infra/error-tracking.ts`, Excel/PDF pelas funções `export-*`.
5. **Dependência por parâmetro quando ajuda o teste:** relógio como `now: Date = new Date()` (padrão de `date-range.ts`), funções injetáveis (padrão de `persist-seller-tokens.ts`, que recebe `decrypt`).
6. **Erros:** nada de `catch {}` vazio. A `lib` lança `Error` com `cause`; a fronteira (route handler) captura, loga com `logServerError` e responde com mensagem genérica. Função que pode falhar na fronteira retorna união discriminada `{ ok: true, … } | { ok: false, … }` (padrão de `requireOrganization` e `parseJsonBody`).
7. **Legibilidade:** funções pequenas, early return, sem mutar argumentos. Comentário explica o *porquê*, não o *quê*. Sem código morto, sem `console.log` commitado, sem TODO sem contexto. Ao remover uma feature, remova todas as referências (código, copy, links, docs).
8. **Tamanho:** arquivo idealmente com menos de 300 linhas. **(dívida)** `DreYearTable.tsx` (2988), `ProductsClient.tsx` (1616), `InventoryHistoryReportEditor.tsx` (1454) e outros passam disso: não aumente esses arquivos, extraia a parte nova.
9. **TypeScript:** sem `any` (use `unknown` + narrowing), sem `@ts-ignore`; `@ts-expect-error` só com comentário explicando.

## Estrutura de pastas (detalhe em `.claude/rules/estrutura.md`)

- `lib/<módulo>/<assunto>` (regra) e `components/<módulo>/<assunto>` (tela), com o **mesmo nome** de módulo e de assunto nos dois lados.
- Caixa é **assunto de negócio** (`billing/`, `counts/`, `reconciliation/`), nunca tipo de arquivo (`modals/`, `utils/`). Tem pelo menos 2 arquivos.
- Arquivo novo entra na caixa do assunto. Módulo com mais de uns 10 arquivos soltos, ou com dois assuntos claros, ganha caixas.
- Na raiz do módulo fica só a entrada e o que várias caixas usam. `src/hooks` é só para hook genérico.
- Sem `index.ts` que só reexporta: importe o arquivo direto.

## SaaS multi-tenant

A Maipo é **multi-tenant** (migração concluída): toda tabela de negócio tem `organizationId` obrigatório, com um guard-rail em runtime (`src/lib/db/db-tenant-guard.ts`) que recusa queries em lote sem esse filtro. Modelo completo e convenções: [`docs/architecture/tenant-data-model.md`](docs/architecture/tenant-data-model.md).

1. `organizationId` é o primeiro parâmetro obrigatório em toda função nova que toca modelo de negócio. **Nunca** crie singletons (`id: "default"`).
2. Rota de API nova usa `requireOrganization()` (não `requireAuth()` puro).
3. Query em lote nova sobre modelo de negócio tem `organizationId` no `where`. Se o modelo for tenant-scoped, adicione-o a `TENANT_SCOPED_MODELS`.

## Segurança (inegociável; detalhe em `.claude/rules/seguranca.md`)

- **Valide toda entrada** na fronteira com Zod (`parseJsonBody`, `parseQuery`): body, query, params, uploads. Tipo TypeScript não valida nada em runtime.
- **Autorização em toda rota e query:** sessão **e** acesso àquele recurso (`where: { id, organizationId }`, contra IDOR). O middleware não substitui essa checagem.
- **Nunca logue nem envie ao Bugsink** tokens, cookies ou dados de comprador (nome, CPF/CNPJ, endereço, telefone, e-mail). Vale para log, commit, resposta do Claude e serviço externo (LGPD).
- Erro para o cliente é genérico (`apiErrorPayload`); o detalhe fica no log do servidor.
- Mudança com implicação de segurança: **diga explicitamente** na resposta.

## Segredos e ambiente

- **O Claude não lê o `.env`**: o sandbox de `.claude/settings.json` bloqueia, e o hook `.claude/hooks/guard-bash.mjs` também. Nome de variável está no `.env.example`. As sessões do Claude usam o `.env.test` (valores falsos, versionado, via `DOTENV_CONFIG_PATH`).
- Nunca coloque segredo real no `.env.test`.
- Script que precisa de credencial real (os `scripts/debug-*` e `probe-*`, que usam token do ML) é rodado pelo usuário no terminal dele. O Claude lê a saída em `tmp/`.
- Variável nova: pergunte antes. Ela entra no `.env.example` e na tabela do README. **(alvo)** `src/lib/infra/env.ts` validando o env com Zod (hoje 15 arquivos leem `process.env` direto).
- Só variável `NEXT_PUBLIC_*` chega ao navegador. Segredo nunca tem esse prefixo.

## Banco (detalhe em `.claude/rules/banco.md`)

- **O Claude nunca toca em produção.** Migration de produção roda sozinha no deploy da Vercel. Processo e o que fazer quando falha: [`docs/operations/production-migrations.md`](docs/operations/production-migrations.md).
- Toda migration é **expand/contract**: precisa funcionar com o código antigo e com o novo.
- Migration sempre via `prisma migrate dev --create-only`. Nunca edite migration já aplicada.
- Dinheiro em `Decimal`, nunca `Float`. Lista sempre paginada, sem query dentro de loop.

## UI (detalhe em `.claude/rules/ui.md`)

- **Design system primeiro:** `src/components/ui` → `src/components/shared` → `npx shadcn add` → só então à mão, compondo primitivos e tokens.
- Variação vira `variant` (`cva`), não componente novo.
- Cores só pelos tokens de `globals.css` e por `lib/ui/tone.ts`. Sem hex e sem paleta crua do Tailwind (`text-emerald-600`) em código novo.
- Copy em português do Brasil.

## Testes

- Todo teste fica numa pasta `__tests__/` ao lado do código que testa (dentro da mesma caixa).
- Toda lógica de dinheiro, imposto, margem ou estoque tem teste.
- Bug corrigido = um teste que o reproduz.
- Rota sensível (auth, permissão, dinheiro) testa também o caso **negado**.
- Componente: busque por papel e nome (`getByRole`), não por classe.

## Pergunte antes de

- Adicionar uma dependência
- Mudar a estrutura de pastas ou as convenções deste arquivo
- Desligar uma regra de lint/TS ou pular um teste
- Mexer em autenticação, headers de segurança, CSP, CORS ou variáveis de ambiente
- Criar migration destrutiva (drop, rename, mudança de tipo com perda) ou índice em tabela grande
- Qualquer coisa que toque produção (banco, Vercel, DevCenter do Mercado Livre, cron-job.org)
- Escrever texto legal (termos, privacidade) ou promessa comercial
