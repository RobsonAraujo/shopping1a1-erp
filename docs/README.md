# Documentação — shopping1a1-erp

Documentação de arquitetura e processos do projeto. O README na raiz cobre setup, deploy e operação; aqui ficam decisões de design e planos de evolução.

## Regras de negócio protegidas

| Documento | Conteúdo |
|-----------|----------|
| [Regras críticas do negócio](CORE_BUSINESS_RULES.md) | Fonte oficial de margem, preço, imposto e DRE: cada regra com ID, fórmula, exemplo travado por teste e status de validação; divergências entre módulos à espera de decisão |

## Arquitetura

| Documento | Conteúdo |
|-----------|----------|
| [Modelo de dados do tenant](architecture/tenant-data-model.md) | Multi-tenancy (concluído): `Organization`, `User`, `OrganizationMlSeller`, classificação das tabelas, guard-rail de isolamento, convenções obrigatórias em código novo |
| [Gatilhos de escala](architecture/saas-scale-triggers.md) | O que mudar quando houver muitos tenants ou receita (cron, ML rate limit, billing, RLS) |
| [Mapa de fontes de dados](architecture/erp-data-sources.md) | Onde cada dado vive, tipos canônicos, APIs existentes e telas |
| [Home (dashboard configurável)](architecture/home-dashboard.md) | O que carrega num acesso, de onde vem o dado de cada widget, custo por carregamento, invariantes e o que fazer quando apertar |

## Operação

| Documento | Conteúdo |
|-----------|----------|
| [Migrations em produção](operations/production-migrations.md) | Migration automática no deploy de produção, expand/contract, backup antes de mudança destrutiva, o que fazer quando falha |
| [Débito técnico](tech-debt.md) | O que ficou para depois, priorizado (P0–P3), com onde está e quando fazer; o que toca o núcleo financeiro vem marcado |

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

O ERP é multi-tenant (`organizationId` obrigatório em toda tabela de negócio). Ao implementar ou alterar código que toca dados, APIs ou autenticação, seguir as convenções em [tenant-data-model.md](architecture/tenant-data-model.md) — não criar singletons, `organizationId` como primeiro parâmetro em funções novas, `requireOrganization()` em rotas novas. Regras gerais de agentes e contribuidores: [AGENTS.md](../AGENTS.md), com o detalhe por área em [`.claude/rules/`](../.claude/rules/) (UI e design system, segurança, banco, núcleo financeiro).
