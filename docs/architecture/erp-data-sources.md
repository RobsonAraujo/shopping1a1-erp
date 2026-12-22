# Mapa de fontes de dados — shopping1a1-erp

> **Uso principal:** Referência rápida para Claude e devs sobre onde cada dado vive, quais tipos são canônicos e como as telas se alimentam. Evita re-exploração do zero a cada sessão.

---

## Módulos e telas

| Rota | O que exibe | Fonte de dados principal |
|------|-------------|--------------------------|
| `/dashboard` | Home operacional: reposição, atalhos, promoções | DB (`replenishment_cycles`, `listings`) + API promoções |
| `/dashboard/resumo` | Redirect → `/dashboard` | — |
| `/dashboard/inventory` | Estoque por SKU (valor, unidades) | DB `warehouse_stock` + ML stock |
| `/dashboard/compras` | Análise por fornecedor + kanban de reposição de compra | ML API + DB `replenishment_cycles` |
| `/dashboard/operacoes-full` | Kanban de envio Full | DB `replenishment_cycles` |
| `/dashboard/envios-full` | Custo de coleta Full por unidade | DB `full_shipments` |
| `/dashboard/produtos` | Cadastro fiscal e custo por SKU; coluna Imposto = % das vendas dos últimos 30 dias apuradas no Tributário | DB `products` + `tax_report_month_snapshots.daily_totals` |
| `/dashboard/lucratividade` | Margem por anúncio (taxa ML, frete, impostos, ads). Padrão: vendas dos últimos 7 dias com média ponderada pelo faturamento (presets Hoje/Ontem/7d/Mês atual/30d/60d/personalizado até 90 dias); opção "Simulação · preço de hoje" (todos os anúncios, média simples). Sem custo/alíquota/kit incompleto ficam fora da média. Imposto = % das vendas dos últimos 30 dias apuradas no Tributário (mesmo de Produtos). No período, custo = o da época de cada venda (nivelamento do DRE, senão o cadastro), como no DRE | ML API (preço/vendas, taxas, ads) + DB `products` + `dre_product_cost_levelings` + `tax_report_month_snapshots.daily_totals` |
| `/dashboard/central-anuncios` | **Central de anúncios**: lista de ações do dia (próprios + catálogo) com preço mínimo por margem-alvo (MC e após ADS) | DB `listing_health` (rodada do botão Atualizar, que chama o ML) + `listings.catalog_*` (lidos na mesma rodada, `price_to_win`) + `listing_action_states`/`listing_targets`. Ver `src/lib/rotina/README.md` |
| `/dashboard/catalog-report` | Status de competição no catálogo. **Desligado** (`reportEnabled: false`): a página mostra um aviso. Religar: [catalog-report-religar.md](../plans/catalog-report-religar.md) | DB `catalog_competition_snapshots` |
| `/dashboard/dre` | DRE mensal (receita, COGS, resultado) | ML API + DB |
| `/dashboard/relatorio-tributario` | Apuração fiscal PIS/COFINS + ICMS/DIFAL por venda | DB `tax_report_month_snapshots` + ML API |
| `/dashboard/configuracoes-tributarias` | Regime tributário, alíquotas | DB `company_tax_settings` + `icms_internal_rates` |
| `/dashboard/insights/curva-a` | **Curva A**: os produtos que somam 80% do faturamento dos últimos 30 dias (até ontem), com dias de estoque, dinheiro para guardar e variação contra os 30 dias anteriores. Pedidos lidos no máximo 1 vez por dia, só quando alguém abre (sem cron); abrir a página não chama o ML | DB `curva_a_snapshots` (1 linha por vendedor, reescrita) + `stock_items`/`products`/`warehouse_stock` só dos produtos da curva; leitura diária via ML API. Código: `src/lib/insights/curva-a/` |
| `/dashboard/anuncios/[mlItemId]` | **Página do anúncio**: foto e preço, vendas por dia dos últimos 30 dias fechados (mesmo período e critério da Curva A), quanto sobra de cada venda (conta da Lucratividade no preço de hoje), dias de estoque com as datas para repor, disputa no catálogo. Só anúncio da própria conta. Cada bloco carrega e falha sozinho | ML API (anúncio, pedidos do produto, taxa, frete, ADS) + DB `listings`/`stock_items`/`warehouse_stock`/`products`/`replenishment_cycles`. Código: `src/lib/items/` |
| `/dashboard/insights/potencial-faturamento` | Potencial de faturamento sem ruptura + capital de giro (a página "Insights" foi removida em 2026-11) | ML API + DB `products` |

---

## Tipos canônicos e onde vivem

### Vendas e tributação (`src/lib/tax-report/types.ts`)

| Tipo | Descrição | Campos-chave |
|------|-----------|---------------------------|
| `TransacaoVenda` | Uma linha de venda enriquecida | `sku`, `ufDestino`, `receitaBruta`, `quantidade` |
| `DetalhamentoTributario` | Venda + todos os impostos calculados | `margemOperacionalEstimada`, `impostoTotal`, `incluidoNaApuracao` |
| `SkuAggregation` | Totais por SKU no período | `sku`, `receitaTotal`, `unidadesVendidas`, `transacoes[]` |
| `ApuracaoConsolidada` | Totais do mês (PIS/COFINS + ICMS) | `diagnostico.creditoPisCofinsPerdidoEstimado`, `difalPorUf` |
| `TaxReportPayload` | Payload completo do snapshot | `consolidado`, `porSku[]`, `year`, `month` |
| `RelatorioConsolidado` | Resumo do mês | `faturamento`, `pisCofinsLiquido`, `margemOperacional` |

### Avaliação financeira (`src/lib/lucratividade/evaluation/financial-evaluation-data.ts`)

| Tipo | Campos-chave |
|------|---------------------------|
| `FinancialEvaluationRow` | `sku`, `title`, `tacosPercent`, `marginAfterAdsPercent`, `marginAfterAdsValue`, `hasActiveAds`, `breakdown.marginPercent` |

### Análise de margem (`src/lib/pricing/financial-margin.ts`)

| Tipo | Descrição |
|------|-----------|
| `FinancialMarginBreakdown` | `marginPercent` (margem base sem ads), `marginValue`, `totalCosts`, `salePrice` |

### Análise de compras (`src/lib/compras/analysis/purchase-analysis.ts`, `src/lib/compras/analysis/purchase-analysis-rows.ts`)

| Tipo | Campos-chave |
|------|---------------------------|
| `PurchaseAnalysisResult` | `coverageDays` (dias de cobertura), `dailyAvg` (média/dia), `performanceTier` ("alta"\|"media"\|"baixa"\|"zero"), `unitsSoldInWindow`, `purchaseStatus` |
| `PurchaseAnalysisItemRow` | `item` (dados ML), `sku`, `totalStock`, `mlStock`, `warehouseStock`, `purchaseLeadTimeDays`, `analysis: PurchaseAnalysisResult` |

### Estoque por relatório (`src/lib/inventory/inventory-stock-report.ts`)

| Tipo | Descrição |
|------|-----------|
| `StockReportRow` | Estoque físico (valor contábil): `skus`, `units`, `stockValue`, `unitCost`. **Não tem coverageDays** — use `PurchaseAnalysisResult.coverageDays` para cobertura em dias. |

---

## APIs existentes

### `POST /api/reports/monthly-tax`
- **Gera** o relatório fiscal do mês (streaming SSE)
- **Persiste** em `tax_report_month_snapshots` via upsert
- Retorna `TaxReportPayload`

### `GET /api/financial-evaluation`
- Retorna `FinancialEvaluationRow[]` com margem por anúncio ativo
- Chama ML API (preços, taxas, ads PADS) + DB (custos de produto)
- Lento (~5s) pois vai ao ML em tempo real
- Query opcional `from`/`to` (`YYYY-MM-DD`): modo período — só anúncios com venda paga; preço médio das vendas; TACOS do mesmo intervalo; resposta inclui `mode`, `salesCount`, `periodDays`
### `GET /api/dre?year=&month=`
- Retorna DRE mensal
- Combina ML API + DB

### `GET /api/inventory/[mlItemId]`
- Estoque e movimentações de um anúncio específico

---

## Padrões do projeto

- **Server Components**: Carregam dados direto (sem fetch HTTP interno). Ver `compras/page.tsx` como modelo.
- **Client Components**: Chamam APIs via `fetch`. Ver `financial-evaluation-client.tsx` como modelo.
- **Sessão**: `const { accessToken } = getSessionAccessState(cookieStore)` + `const { userId } = readSession(cookieStore)`. `userId` = `sellerId` no banco.
- **Redirecionamento**: `if (session.needsRefresh) redirect(refreshSessionPath(pathname))`
- **UI**: Usar componentes de `src/components/ui/` (Button, Card, Badge, etc.)
- **Tipos canônicos**: Sempre importar de `src/lib/tax-report/types.ts` ou `src/lib/lucratividade/evaluation/financial-evaluation-data.ts` — nunca redefinir localmente.
