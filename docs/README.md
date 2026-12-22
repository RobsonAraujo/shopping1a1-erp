# Documentação — shopping1a1-erp

Documentação de arquitetura e processos do projeto. O README na raiz cobre setup, deploy e operação; aqui ficam decisões de design e planos de evolução.

## Arquitetura

| Documento | Conteúdo |
|-----------|----------|
| [Modelo de dados do tenant](architecture/tenant-data-model.md) | Multi-tenancy (concluído): `Organization`, `User`, `OrganizationMlSeller`, classificação das tabelas, guard-rail de isolamento, convenções obrigatórias em código novo |
| [Gatilhos de escala](architecture/saas-scale-triggers.md) | O que mudar quando houver muitos tenants ou receita (cron, ML rate limit, billing, RLS) |
| [Mapa de fontes de dados](architecture/erp-data-sources.md) | Onde cada dado vive, tipos canônicos, APIs existentes e telas |
| [Home (dashboard configurável)](architecture/home-dashboard.md) | O que carrega num acesso, de onde vem o dado de cada widget, custo por carregamento, invariantes e o que fazer quando apertar |

## Decisões

| Documento | Conteúdo |
|-----------|----------|
| [0001: estrutura de pastas](decisions/0001-estrutura-de-pastas.md) | Módulo e assunto em `lib` e `components`, por que não `src/features`, alternativas descartadas |
| [0002: padrão de tela de lista](decisions/0002-padrao-de-tela-de-lista.md) | Cabeçalho com ações, chips de situação com contagem, filtros por dimensão, linha com Editar + ⋯ (primeira tela: Meus produtos) |

## Planos de features (ainda não implementadas)

| Documento | Conteúdo |
|-----------|----------|
| [Kit próprio: estoque contado pelo componente](plans/kit-proprio.md) | Problemas, pesquisa do código (estoque, conta do Full, Compras, custo de kit), decisões de 15/12/2026, regras propostas e plano em 4 fases |
| [Relatório de catálogo: como religar](plans/catalog-report-religar.md) | Por que o relatório e o cron foram desligados (12/2026), causa provável do cron parado, desenho do cron por anúncio, conta de custo e passo a passo |

## Operação

| Documento | Conteúdo |
|-----------|----------|
| [Migrations em produção](operations/production-migrations.md) | Migration automática no deploy de produção, expand/contract, backup antes de mudança destrutiva, o que fazer quando falha |

## Documentação por módulo

Módulos com README co-localizado (padrão do projeto):

- [Relatório tributário](../src/lib/tax-report/README.md)
- [Incentivo fiscal de ICMS por NCM (venda interna)](../src/lib/tax-incentives/README.md)
- [Simples Nacional](../src/lib/simples-nacional/README.md)
- [DRE](../src/lib/dre/README.md)
- [Estoque automático — livro de estoque, baixa por venda, Full, custo por lote, inventário](../src/lib/stock/README.md)
- [Estoque — fechamento mensal (Histórico)](../src/lib/inventory/README.md)
- [Tutoriais guiados (tours): quando fazer, como criar e subir a versão](../src/lib/tutorials/README.md)
- [Central de anúncios — ações do dia (módulo `rotina`)](../src/lib/rotina/README.md)

## Processo

O ERP é multi-tenant (`organizationId` obrigatório em toda tabela de negócio). Ao implementar ou alterar código que toca dados, APIs ou autenticação, seguir as convenções em [tenant-data-model.md](architecture/tenant-data-model.md) — não criar singletons, `organizationId` como primeiro parâmetro em funções novas, `requireOrganization()` em rotas novas. Regras gerais de agentes e contribuidores: [AGENTS.md](../AGENTS.md), com o detalhe por área em [`.claude/rules/`](../.claude/rules/) (UI e design system, segurança, banco, estrutura de pastas).
