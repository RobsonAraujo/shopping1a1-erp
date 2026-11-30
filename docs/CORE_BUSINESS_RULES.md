# Regras críticas do negócio: margem, preço, tributo e DRE

Fonte oficial das regras que decidem lucratividade, preço, imposto e resultado na Maipo. Nenhuma fórmula daqui muda sem aprovação explícita do responsável pelo produto, pelo protocolo em [`.claude/rules/nucleo-financeiro.md`](../.claude/rules/nucleo-financeiro.md).

## Como usar este documento

- **Cada regra tem um ID** (`LUC-01`, `TRI-05`…). Código, testes e conversas citam o ID.
- **"Comportamento encontrado no código"** descreve o que o sistema faz hoje. **"Regra oficial confirmada"** só é preenchida quando o responsável pelo produto valida. Até lá, o comportamento atual é a referência: ele não está "certo", está **travado**.
- **Status:**
  - `PENDENTE DE VALIDAÇÃO`: mapeada a partir do código, ainda não confirmada.
  - `VALIDADA`: o responsável confirmou fórmula e exemplo (data no campo "Última validação").
  - `ALTERAÇÃO APROVADA`: a regra mudou com aprovação registrada no histórico.
- **Testes de referência** (`src/**/__tests__/*.reference.test.ts`) travam os exemplos de cada regra com valor exato. Rode `npm run test:core`. Um número diferente é uma mudança de regra, não um ajuste de teste.
- **Divergências** (`DIV-xx`, no fim) são pontos em que dois módulos calculam a mesma coisa de jeitos diferentes, ou em que o comportamento parece errado. Nenhuma foi corrigida: cada uma espera decisão.
- Linhas de código conferidas em 2026-11-30. Elas mudam com o tempo; o nome da função é a referência estável.
- Detalhe técnico de cada módulo (operação, limitações) continua nos READMEs: [DRE](../src/lib/dre/README.md), [Tributário](../src/lib/tax-report/README.md), [Incentivo ICMS](../src/lib/tax-incentives/README.md), [Simples](../src/lib/simples-nacional/README.md), [Ações do dia](../src/lib/rotina/README.md), [Estoque](../src/lib/stock/README.md). A fórmula oficial é a daqui.

## Protocolo (resumo)

Antes de qualquer mudança que possa alterar um resultado destas regras, **pare** e apresente: (1) como funciona hoje, (2) o que será alterado, (3) impacto, (4) comparação antes × depois com exemplo, (5) motivo, (6) pedido de confirmação. Silêncio ou pedido genérico não é autorização. Detalhe e proibições: [`.claude/rules/nucleo-financeiro.md`](../.claude/rules/nucleo-financeiro.md).

## Índice

Status de todas: **PENDENTE DE VALIDAÇÃO** (mapeamento de 2026-11-30). Teste: arquivo de referência que trava o exemplo ("—" = depende de IO ou ainda sem teste de referência).

| ID | Regra | Teste de referência |
|---|---|---|
| BASE-01 | Arredondamento de dinheiro e % | `pricing/margin` |
| BASE-02 | Fuso, data da venda e pedidos considerados | — |
| LUC-01 | Margem de contribuição por unidade | `pricing/margin` |
| LUC-02 | Margem após ADS (TACOS) | `pricing/margin` |
| LUC-03 | TACOS do Product Ads | `pricing/margin` |
| LUC-04 | Custo de precificação do produto | `pricing/margin` |
| LUC-05 | Custo e imposto de kit | `products/kit` |
| LUC-06 | Troca de lote (PEPS) e nivelamento de custo | — |
| LUC-07 | Lucratividade no preço de hoje: entradas | — |
| LUC-08 | Lucratividade no período: entradas | `lucratividade/summary` |
| LUC-09 | Média da Lucratividade e exclusões | `lucratividade/summary` |
| LUC-10 | Canal B2B e composição das vendas | — |
| LUC-11 | "Margem operacional" do Tributário | — |
| PRE-01 | Preço mínimo linear (estimativa) | `pricing/margin` |
| PRE-02 | Preço mínimo refinado da Lucratividade | — |
| PRE-03 | Preço mínimo com faixas de frete (pisos) | `rotina/pricing` |
| PRE-04 | Piso efetivo, PMA e desconto máximo | `rotina/pricing` |
| PRE-05 | Simulador de preço | `rotina/pricing` |
| PRE-06 | Custo máximo de compra ("pague até") | `calculadora/purchase-cost` |
| PRE-07 | Regras e metas das Ações do dia | `rotina/pricing` |
| PRE-08 | Subir preço no catálogo | `rotina/pricing` |
| PRE-09 | Preço de atacado (B2B) | `pricing/margin` |
| PRE-10 | Calculadoras públicas | — |
| TRI-01 | Regime e padrões fiscais da empresa | `tax-report/tax` |
| TRI-02 | Alíquota interestadual de ICMS | `tax-report/tax` |
| TRI-03 | ICMS na venda interna | `tax-report/tax` |
| TRI-04 | Incentivo de ICMS por NCM | `tax-report/tax` |
| TRI-05 | DIFAL e DIFAL não recolhido | `tax-report/tax` |
| TRI-06 | Crédito de ICMS na compra e ressarcimento de ST | `tax-report/tax` |
| TRI-07 | PIS/COFINS não cumulativo | `tax-report/tax` |
| TRI-08 | Créditos de 9,25% sobre outras despesas | `tax-report/tax` |
| TRI-09 | Imposto operacional por venda | `tax-report/tax` |
| TRI-10 | Agregação mensal, % por anúncio e apuração | — |
| TRI-11 | Imposto do anúncio = últimos 30 dias | — |
| TRI-12 | CBS/IBS (informativo) | — |
| TRI-13 | Simples Nacional | `simples-nacional/simples` |
| TRI-14 | Simulador Simples × Lucro Real | — |
| DRE-01 | Estrutura e subtotais | `dre/dre` |
| DRE-02 | Faturamento e canceladas/devolvidas | `dre/dre` |
| DRE-03 | Classificação da fatura do ML e sinais | `dre/dre` |
| DRE-04 | Planilha Por Vendas (conciliação) | `dre/dre` |
| DRE-05 | Competência e guarda de mês errado | — |
| DRE-06 | Sync, merge e ciclo da conciliação | — |
| DRE-07 | Imposto sobre vendas | `dre/dre` |
| DRE-08 | DIFAL cobrado pelo ML | `dre/dre` |
| DRE-09 | Custo do produto (CMV) | — |
| DRE-10 | Custos manuais (fixo, investimento, não operacional) | — |
| DRE-11 | Total do ano e Home | — |

Atalhos da tabela: `pricing/margin` = `src/lib/pricing/__tests__/margin.reference.test.ts`, e assim por diante (`src/lib/<pasta>/__tests__/<nome>.reference.test.ts`).

---

## Base

### BASE-01 · Arredondamento de dinheiro e %

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/pricing/__tests__/margin.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:** `roundMoney(v) = Math.round(v × 100) / 100`. `percentOfSale(v, preço) = preço ≤ 0 ? null : roundMoney(v ÷ preço × 100)`.
- **Detalhe:** arredonda o float, com meio para cima (+∞): `10,125 → 10,13`, mas `−10,125 → −10,12` e `1,005 → 1,00` (o float de 1,005 é 1,00499…). Margem % é calculada a partir do valor já arredondado.
- **Outros arredondamentos:** TACOS 2 casas; % de imposto do anúncio 2 casas (Lucratividade) e **sem arredondar** na DRE; desconto máximo de promoção inteiro para baixo; teto de catálogo e preço na NF para baixo no centavo; dinheiro no banco em `Decimal(18,2)`, % em `Decimal(8,4)`; payload da DRE em JSON (float).
- **Exemplo → resultado:** `percentOfSale(5,88; 33,17) = 17,73`.
- **Código:** `src/lib/pricing/financial-margin.ts:55-62` (`roundMoney`, `percentOfSale`). Cópias locais de `round2` em `lucratividade/margin-summary.ts:82`, `sales-mix.ts:402`, `product-groups.ts:59`.
- **Depende disto:** todas as regras abaixo.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### BASE-02 · Fuso, data da venda e pedidos considerados

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum (depende de IO)

**Comportamento encontrado no código**
- **Regra:** o fuso do negócio é `America/Sao_Paulo` (`src/config/reports.ts:2`). A data que decide o mês ou o dia de uma venda é `date_closed` do pedido (`src/config/stock-planning.ts`, `salesWindowDateField`). Contam pedidos com status `paid` (`src/lib/mercadolibre/api.ts:519-537`).
- **Mês:** do dia 1 às 00:00 até o último dia 23:59:59,999 em SP; o mês corrente termina em "agora" (`getCalendarMonthRange`, `src/lib/mercadolibre/revenue-periods.ts:118-130`).
- **Dia da venda:** dia civil de SP (`zonedYmd`, `src/lib/report-timezone.ts:21-27`; `orderDateYmdFromOrder`, `api.ts:469-480`).
- **Depende disto:** DRE, Tributário, Lucratividade no período, 30 dias de imposto, nivelamento de custo.
- **Testes existentes:** `revenue-periods.test.ts`, `paid-order-lines.test.ts`, `daily-totals.test.ts`.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

---

## Lucratividade e margens

### LUC-01 · Margem de contribuição por unidade

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/pricing/__tests__/margin.reference.test.ts`

**Comportamento encontrado no código**
- **Descrição:** o motor único de margem por unidade. Usado pela Lucratividade, Ações do dia, Calculadora, buscas de preço mínimo e calculadora pública.
- **Fórmula** (cada entrada arredondada antes):
  ```
  tarifa      = max(0, mlFeeAmount)
  rebate      = min(max(0, mlFeeRebate), tarifa)
  frete       = max(0, shippingCost)
  custo       = max(0, productCost)          (null → 0 e marca incompleto)
  extras      = max(0, extraCosts)           (null → 0 e marca incompleto)
  imposto     = round(preço × taxRatePercent ÷ 100)   (sem piso: % negativo reduz o custo)
  custoTotal  = round(tarifa + frete + custo + extras + imposto − rebate)
  margem      = round(preço − custoTotal)
  margem %    = percentOfSale(margem, preço)
  ```
- **Variáveis:** `salePrice`, `mlFeeAmount` (tarifa do ML, já com a tarifa fixa), `mlFeeRebate` (desconto de tarifa em promoção), `shippingCost` (frete pago pelo vendedor), `productCost` (LUC-04), `extraCosts`, `taxRatePercent` (TRI-11 ou alíquota do Simples).
- **Imposto "por dentro":** o % incide sobre o preço de venda bruto.
- **Exemplos → resultado:**
  - Cabo 10m: preço 33,17, tarifa 4,31, frete 6,65, custo 11,97, extras 0,30, imposto 12,25% → imposto 4,06, custos 27,29, **margem 5,88 (17,73%)**.
  - Cabo em promoção: 26, tarifa 3,38, rebate 1,56, frete 6,65, custo 11,97 → custos 20,44, **margem 5,56 (21,38%)**.
  - Imposto −3% em R$ 100 (tarifa 10, frete 5, custo 50) → imposto −3, **margem 38**.
- **Código:** `computeFinancialMargin`, `src/lib/pricing/financial-margin.ts:71-188`.
- **Depende disto:** `/api/financial-evaluation`, `/api/rotina/*`, `/api/calculadora/*`, telas Lucratividade, Ações do dia, Calculadora, detalhe do anúncio, `MarginCalculator` (marketing).
- **Decisão anterior (a confirmar aqui):** imposto negativo é legítimo (Lucro Real com ICMS-ST interestadual e ressarcimento), confirmado pelo usuário em 2026-11.
- **Divergências:** DIV-09, DIV-10.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### LUC-02 · Margem após ADS (TACOS)

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/pricing/__tests__/margin.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:**
  ```
  margemAposAds %  = round(margem % − TACOS)                (pontos percentuais; TACOS null → 0)
  deduçãoAds R$    = TACOS ≠ null ? round(preço × TACOS ÷ 100) : custoAdsPorUnidade
  margemAposAds R$ = round(margem − deduçãoAds)
  ```
- **Descrição:** o ADS é rateado pelo preço (TACOS × preço), não pelo custo real por unidade vendida.
- **Exemplos → resultado:**
  - R$ 100, MC 35%, TACOS 7% → **28% e R$ 28**.
  - R$ 47,36, MC 16,36 (34,54%), TACOS 5,68%, gasto 8,91 em 3 un. → custo/un. 2,97 (informativo), imputado 2,69, **28,86% e R$ 13,67**.
- **Código:** `computeMarginAfterAds`, `src/lib/pricing/financial-margin.ts:205-266`.
- **Depende disto:** Lucratividade (coluna após ADS e média), Ações do dia (regra de margem mínima), simulador, preço mínimo após ADS.
- **Divergências:** DIV-17, DIV-26.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### LUC-03 · TACOS do Product Ads

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/pricing/__tests__/margin.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:** `TACOS % = receita > 0 ? round(gasto ÷ (total_amount + organic_units_amount) × 100, 2) : (gasto > 0 ? null : 0)`. ACOS = `metrics.acos` arredondado, só exibição.
- **Janelas:** 7 dias até hoje em SP (`PRODUCT_ADS_PERIOD_DAYS = 7`), limite de 90 dias para trás. Lucratividade "hoje" usa 7 dias; no período, as datas do período; Ações do dia 7 dias; Calculadora "hoje" (1 dia) com 7 dias sob demanda. Anúncio sem linha no Product Ads = TACOS 0, gasto 0. API fora do ar = ADS indisponível (margem após ADS vazia).
- **Exemplos → resultado:** gasto 30 sobre 400 + 600 → **3%**; gasto 10 sobre 200 + 100 → **3,33%**; gasto 10 sem venda → **null** ("gasto sem venda").
- **Código:** `computeTacosPercent`, `src/lib/mercadolibre/product-ads-metrics.ts:136-147`; janelas em `:5-8, 93-134`; `src/lib/pricing/tacos-basis.ts`.
- **Divergências:** DIV-17.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### LUC-04 · Custo de precificação do produto

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/pricing/__tests__/margin.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:** `custo = round((temST ? custoComST : custoNF) × (1 + IPI ÷ 100))`. Sem custo NF válido, ou ST marcado sem custo com ST → sem custo (`null`).
- **Não desconta** crédito de ICMS nem de PIS/COFINS: os créditos ficam no % de imposto do Tributário (TRI-09).
- **Custos extras:** `round(max(0, Product.extraCosts))`, somados à parte na margem (LUC-01).
- **Busca do custo de um anúncio:** cadastro por `mlItemId` (opção de venda usa o principal) → por SKU normalizado; produto com `needsCostReview = true` conta como sem cadastro.
- **Exemplos → resultado:** custo NF 11,90 + IPI 5% → **12,50**; custo com ST 11,50 + IPI 10% → **12,65**.
- **Código:** `computeEffectivePricingCost`, `src/lib/pricing/product-pricing.ts:42-71`; `resolveProductPricing` `:145-172`; `src/lib/products/product-data.ts:298, 325-367`.
- **Depende disto:** LUC-01, PRE-06, DRE-09, estoque (custo de lote), inventário, capital de giro.
- **Divergências:** DIV-10, DIV-27, DIV-29.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### LUC-05 · Custo e imposto de kit

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/products/__tests__/kit.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula** (kit sem SKU próprio, composição cadastrada no anúncio):
  ```
  custo   = Σ custo_i × qtd_i
  extras  = Σ extras_i × qtd_i
  imposto % = Σ (custo_i × qtd_i × imposto_i) ÷ Σ (custo_i × qtd_i)   (só componentes com %; nenhum → null)
  ```
  Nada é arredondado aqui. Componente sem cadastro fica fora e o kit sai da média (`kit_incomplete`).
- **Exemplo → resultado:** 2 × A (custo 10, extras 1, 10%) + 1 × B (custo 30, 4%) → **custo 50, extras 2, imposto 6,4%**.
- **Código:** `resolveKitPricing`, `src/lib/products/kit-data.ts:59-91`.
- **Divergências:** DIV-13.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### LUC-06 · Troca de lote (PEPS) e nivelamento de custo

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum (depende de IO)

**Comportamento encontrado no código**
- **Regra:** o estoque consome o lote mais antigo primeiro (`planConsumption`). Quando o lote ativo acaba, `applyCostSwitch` grava um nivelamento (`DreProductCostLeveling`) com o custo do lote **antigo**, do dia seguinte ao último nivelamento (ou à criação do produto) até a véspera da troca (dia de SP), e **sobrescreve o custo do cadastro** com o lote novo. O dia da troca já usa o custo novo. Editar o cadastro corrige o lote ativo.
- **Efeito:** a margem (LUC-01) não lê o lote de cada venda; ela usa o custo do cadastro. A DRE usa o nivelamento na data da venda (DRE-09).
- **Código:** `src/lib/stock/stock-lots.ts:65-96` (`planConsumption`), `:281-348` (`applyCostSwitch`), `:364-389` (`syncActiveLotCostFromProduct`); nivelamento manual sem sobreposição em `src/lib/dre/dre-product-cost-leveling.ts:175-207`.
- **Testes existentes:** `src/lib/stock/__tests__/stock-lots.test.ts`, `dre-product-cost-leveling.test.ts`.
- **Divergências:** DIV-11.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### LUC-07 · Lucratividade no preço de hoje: entradas

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum (depende de IO)

**Comportamento encontrado no código**
- **Preço:** `/items/{id}/sale_price` (`amount`); promoção quando `regular_amount > amount`. Falha → `item.price`.
- **Tarifa:** `listing_prices.sale_fee_amount` no preço de hoje (já inclui a tarifa fixa).
- **Frete:** `shipping_options/free … coverage.all_country.list_cost` no preço de hoje; sem frete grátis → 0. Sem regra de Flex neste modo.
- **Rebate:** só com promoção, no MLB: rebate da **última venda paga** (`sale_fee.rebate ÷ qtd`, ou tarifa cheia − `sale_fee` do pedido).
- **Custo e imposto:** LUC-04 e TRI-11 (ou alíquota do Simples). Só anúncios `active` ou `paused`.
- **Código:** `buildRowForItem`, `src/lib/lucratividade/financial-evaluation-data.ts:521-707`; `src/lib/mercadolibre/listing-fees.ts`, `seller-shipping-cost.ts`, `last-sale-fee-rebate.ts:53-99, 184-210`.
- **Decisão anterior (a confirmar aqui):** rebate da promoção = o da última venda, por escolha do usuário (2026-11).

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### LUC-08 · Lucratividade no período: entradas

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/lucratividade/__tests__/summary.reference.test.ts`

**Comportamento encontrado no código**
- **Vendas:** pedidos `paid` por `date_closed` no período; linha de pedido cancelado fica fora; **devolução não é descontada**.
- **Preço:** `round(Σ preço × qtd ÷ Σ qtd)`.
- **Tarifa:** média do `sale_fee` dos pedidos (o `sale_fee` é **por unidade** e já vem líquido de rebate; rebate = 0). Sem `sale_fee` → `listing_prices` no preço médio (bruto).
- **Frete:** `round(cotação × (un. − un. Flex) ÷ un.)`. Venda Flex não paga a cotação: o bônus de envio paga a entrega.
- **Custo e imposto:** o **cadastro de hoje** e o **% de 30 dias de hoje**, também para vendas passadas.
- **Exemplo → resultado:** 10 un., 4 Flex, cotação 20 → **frete 12 por unidade**.
- **Código:** `buildRowForPeriodItem`, `financial-evaluation-data.ts:758-930`; `period-sales-aggregate.ts:51-140`; `averageShippingPerUnit`, `sales-mix.ts:84-92`; `flex-shipments.ts:30-100`.
- **Decisão anterior (a confirmar aqui):** Flex com frete R$ 0 (bônus cancela o frete), 2026-11.
- **Divergências:** DIV-08, DIV-11, DIV-14.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### LUC-09 · Média da Lucratividade e exclusões

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/lucratividade/__tests__/summary.reference.test.ts`

**Comportamento encontrado no código**
- **Fica fora da média** (nesta ordem): sem margem calculada (`incomplete`), kit com componente sem cadastro (`kit_incomplete`), sem custo (`missing_cost`), sem alíquota (`missing_tax`); no período, também sem unidade vendida.
- **Período (ponderada pelo faturamento):** `MC % = round(Σ margem_i × un_i ÷ Σ preço_i × un_i × 100)`. Após ADS: igual, só anúncios com ADS disponível.
- **Preço de hoje (simples):** `MC % = Σ MC% ÷ n`.
- **Linha por produto** (opções de venda agrupadas) e segmentos Próprios/Catálogo usam a mesma ponderação.
- **Exemplos → resultado:** 17% em 1 un. + 5% em 100 un. → **5,12%** (total R$ 517); R$ 1.000 a 10% (1 un.) + R$ 10 a 30% (10 un.) → **11,82%**; simples (17 + 5) ÷ 2 → **11%**.
- **Código:** `marginExclusionReason` e `computeMarginSummary`, `src/lib/lucratividade/margin-summary.ts:39-202`; `product-groups.ts:69-128`; `listing-segment.ts:18-29`.
- **Divergências:** DIV-17.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### LUC-10 · Canal B2B e composição das vendas

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum (depende de IO)

**Comportamento encontrado no código**
- **Canal:** B2B quando `order.tags` ou `context.flows` contém `b2b`; senão varejo.
- **Margem por modalidade:** LUC-01 com preço médio e tarifa média da modalidade, frete pela regra do Flex, **mesmo custo, extras e imposto** do anúncio, rebate 0. B2B paga o imposto cheio.
- **Divisão por canal:** receita de todas as linhas; margem só das incluídas: `round(Σ margem × un ÷ Σ preço médio × un × 100)`.
- **Logística:** `fulfillment` → Full; `self_service` → Flex; `xd_drop_off`, `drop_off`, `cross_docking` → coleta. Painel limitado a 1.500 envios.
- **Código:** `src/lib/mercadolibre/order-channel.ts:11-17`; `src/lib/lucratividade/sales-mix.ts:108-124, 215-259, 411-463`; `sales-mix-orders.ts:22-125`.
- **Testes existentes:** `sales-mix.test.ts` (inclui o caso −3,40% B2B), `period-sales-aggregate.test.ts`.
- **Divergências:** DIV-18.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### LUC-11 · "Margem operacional" do Tributário

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum

**Comportamento encontrado no código**
- **Fórmula:** `margemOperacional = receitaBruta − (custoAquisição + extras) × qtd − impostoOperacional`. Não desconta tarifa do ML, frete nem ADS.
- **Código:** `src/lib/tax-report/service/compute-report.ts:109-125`; consolidado em `aggregation/agregador-por-sku.ts:182-197`.
- **Divergências:** DIV-09.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

---

## Precificação

### PRE-01 · Preço mínimo linear (estimativa)

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/pricing/__tests__/margin.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:**
  ```
  tarifaLíquida = round(max(0, tarifa − rebate limitado))
  %variável     = (tarifaLíquida + frete) ÷ preçoAtual + imposto% ÷ 100 + (base após ADS ? TACOS ÷ 100 : 0)
  denominador   = 1 − %variável − meta ÷ 100        (≤ 0 → impossível)
  preçoMínimo   = round(round(custo + extras) ÷ denominador)
  ```
  Trata tarifa e frete como proporcionais ao preço de hoje (aproximação). Também é o valor provisório da coluna "preço p/ meta" da Lucratividade enquanto o refinado (PRE-02) não volta.
- **Exemplos → resultado:** Cabo promo, meta 6% de contribuição → **R$ 19,49**; R$ 100 (tarifa 10, frete 5, custo 50), TACOS 7%, meta 28% após ADS → **R$ 100**; meta 80% → **impossível**.
- **Código:** `computeMinSalePriceForTargetMargin`, `src/lib/pricing/financial-margin.ts:300-377`; `estimateMinPriceForTarget`, `src/lib/lucratividade/target-margin.ts:57-111`.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### PRE-02 · Preço mínimo refinado da Lucratividade

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum (depende de IO)

**Comportamento encontrado no código**
- **Regra:** bisseção com cotação real do ML (tarifa e frete) em cada preço. Começa em `max(preço, estimativa × 1,25)` e expande × 1,35 até a meta fechar; até 8 iterações e 4 expansões; devolve o lado em que a meta fecha. Supõe que a margem sobe com o preço, então **ignora faixas de frete**. Só roda com meta entre 0 e 100.
- **Código:** `refineMinSalePriceForTargetMargin`, `src/lib/pricing/refine-min-sale-price.ts:121-260`; chamada em `financial-evaluation-data.ts:1333-1360`.
- **Teste existente:** `refine-min-sale-price.test.ts` (reimplementa o laço; não chama a função).
- **Divergências:** DIV-15.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### PRE-03 · Preço mínimo com faixas de frete (pisos)

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/rotina/__tests__/pricing.reference.test.ts`

**Comportamento encontrado no código**
- **Regra:** divide o intervalo `[custo + extras, alto]` em trechos de frete constante (acha o limiar do frete por bisseção, até 3 limiares), faz bisseção em cada trecho (10 iterações) e devolve o menor preço que fecha a meta e as **faixas proibidas** (preços acima do mínimo em que a meta não fecha, por causa do frete). Dois pisos: MC e após ADS. O de após ADS só existe com ADS disponível e sem "gasto sem venda"; com TACOS 0, igual ao de MC.
- **Precisão:** a busca para antes do centavo exato; o mínimo fica alguns centavos acima da fórmula, sempre do lado em que a meta fecha.
- **Exemplos → resultado** (custo 40, imposto 10%, frete 0, meta 10%): Clássico 12% (fórmula 58,82) → **58,87**; Premium 17% (fórmula 63,49) → **63,50**; Premium com TACOS 5% após ADS (fórmula 68,97) → **69,01**.
- **Código:** `findMinSalePriceBySegments`, `src/lib/pricing/min-price-segments.ts:121-225`; `computeFloorsWithQuotes`, `src/lib/rotina/floors.ts:141-206`.
- **Depende disto:** Ações do dia (piso, faixas, desconto), Calculadora.
- **Divergências:** DIV-15.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### PRE-04 · Piso efetivo, PMA e desconto máximo

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/rotina/__tests__/pricing.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:**
  ```
  pisoMargem = pisoAposAds ?? pisoMC
  pisoEfetivo = max(pisoMargem, PMA); PMA dentro de faixa proibida → round(fim da faixa + 0,01)
  baseDesconto = preço original ?? preço de venda
  descontoMáx % = pisoEfetivo ≥ base ? 0 : ⌊(1 − pisoEfetivo ÷ base) × 100⌋
  abaixoDoPMA = PMA > 0 e preço < PMA − 0,005 ? round(PMA − preço) : null
  ```
- **Catálogo:** preço p/ ganhar < piso − 0,005 → não dá para ganhar; dentro de faixa proibida → sugere logo abaixo da faixa (`round(início − 0,01)`).
- **Busca do PMA:** do anúncio principal → do próprio → por SKU, só se o anúncio não tem cadastro vinculado.
- **Exemplos → resultado:** piso após ADS 63,49 sobre base 80 → **desconto 20%**; PMA 70 → **piso 70, desconto 12%**; PMA 70 dentro da faixa 65–79,99 → **piso 80, desconto 0**; preço 69,99 com PMA 70 → **0,01 abaixo**.
- **Código:** `buildFloorView` e `catalogVerdict`, `src/lib/rotina/floor-view.ts:55-190`; `belowPmaBy`, `src/lib/pricing/pma.ts:10-14`; `resolvePmaPrice`, `financial-evaluation-data.ts:372-393`.
- **Divergências:** DIV-19.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### PRE-05 · Simulador de preço

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/rotina/__tests__/pricing.reference.test.ts`

**Comportamento encontrado no código**
- **Regra:** "e se eu vender a R$ X?" = LUC-01 + LUC-02 com tarifa e frete cotados no preço X. Decide pela margem após ADS; cai para a MC quando o ADS está indisponível ou há gasto sem venda. Atinge a meta quando `margem ≥ meta − 1e-9`.
- **Clássico ↔ Premium:** recota só a tarifa com o outro tipo; frete, custo, imposto, rebate (limitado à nova tarifa), TACOS, meta e PMA ficam iguais.
- **TACOS hoje × 7 dias:** recalcula com a tarifa e o frete guardados, sem nova cotação.
- **Exemplo → resultado:** R$ 100, tarifa 12, frete 0, custo 50, imposto 10%, TACOS 4% → **MC 28%, após ADS 24% (decide), atinge meta de 6%**.
- **Código:** `simulateMarginAtPrice`, `src/lib/rotina/simulate-margin.ts:35-101`; `src/lib/rotina/simulate.ts:122-367`; `src/lib/pricing/tacos-basis.ts:81-124`; `src/lib/calculadora/live-read.ts`.
- **Depende disto:** `/api/rotina/simulate*`, `/api/calculadora/*`, `RotinaPriceSimulator`, `CalculatorPanel`.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### PRE-06 · Custo máximo de compra ("pague até")

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/calculadora/__tests__/purchase-cost.reference.test.ts`

**Comportamento encontrado no código**
- **Regra:** o maior custo do produto (em centavos, por bisseção com o veredito do simulador PRE-05) que ainda fecha a meta no preço cotado. Tarifa, frete, imposto e ADS ficam fixos. Nem com custo 0 fecha → sem limite.
- **Conversão NF:** `fatorNF = (custoComST ÷ custoNF ?? 1) × (1 + IPI ÷ 100)`; NF → custo = `round(nf × fatorNF × unidades)`; custo → NF = `⌊custo ÷ unidades ÷ fatorNF⌋` no centavo. A base NF só vale se refaz o custo da leitura (tolerância 0,011 × unidades); kit de vários produtos fica no custo da conta.
- **Exemplos → resultado:** R$ 100, tarifa 12, imposto 10%, TACOS 4%, meta 6% → **pague até R$ 68,00** (meta 0% → 74,00); fator 1,15 × 1,10 = 1,265: NF 40 → custo 50,60; custo 68 em 2 un. com IPI 5% → **NF 32,38**.
- **Código:** `src/lib/calculadora/purchase-cost.ts:44-138`.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### PRE-07 · Regras e metas das Ações do dia

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/rotina/__tests__/pricing.reference.test.ts`

**Comportamento encontrado no código**
- **Metas padrão** (`src/config/rotina.ts`): margem mínima 2% após ADS (próprio e catálogo), TACOS 10%, folga do catálogo 3%, alta mínima 2%, janela de vendas 14 dias. Limites: margem −20..100, TACOS 0..100.
- **Meta que vale:** a do anúncio; senão a do segmento (catálogo ou próprio).
- **Margem que decide:** após ADS; MC quando o ADS está indisponível ou há gasto sem venda (com o motivo); anúncio excluído (LUC-09) não tem margem.
- **Regras:** `margin_below_min` quando `margem < mínimo`; `tacos_above` em anúncio próprio com ADS ativo e (gasto sem venda ou TACOS > meta); `below_pma` (PRE-04).
- **Código:** `src/lib/rotina/rules.ts:32-221`; `src/lib/rotina/settings-shared.ts:37-43`.
- **Divergências:** DIV-16, DIV-17.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### PRE-08 · Subir preço no catálogo

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/rotina/__tests__/pricing.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:**
  ```
  teto   = ⌊mais barato de outro vendedor × (1 − folga ÷ 100) × 100 + 1e-6⌋ ÷ 100   (dentro de faixa proibida → round(início − 0,01))
  ganho  = round(teto − preço);  ganho % = round(ganho ÷ preço × 100)
  vira tarefa: ganho > 0 e ganho % ≥ alta mínima, ou sozinho no produto
  ganho mensal = Math.round(ganho × vendas/dia × 30)
  ```
  É estimativa (o ML não publica o peso de preço × entrega × reputação). Concorrentes lidos há mais de 3 h não valem.
- **Exemplo → resultado:** mais barato 45, folga 3%, preço 40 → **teto 43,65, ganho 3,65 (9,13%)**; com faixa 43–47 → **teto 42,99**.
- **Código:** `estimateCatalogRaise`, `src/lib/rotina/catalog-raise.ts:61-164`; ganho mensal em `src/lib/rotina/view.ts:636-639`.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### PRE-09 · Preço de atacado (B2B)

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/pricing/__tests__/margin.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:**
  ```
  custosFixos   = round(tarifaLíquida + frete + custo + extras)     (imposto = 0, "repasse B2B"; ADS ignorado)
  margemAlvo R$ = round(margemAtual R$ × (1 − redução ÷ 100))
  preço         = round(custosFixos + margemAlvo R$)                (≤ 0 → impossível)
  ```
  Tarifa e frete são os do varejo, sem recotar. Reduções padrão 10/15/20%; quantidades mínimas 1 (âncora) / 5 / 10.
- **Exemplo → resultado:** tarifa 10, frete 5, custo 50, extras 1, margem atual R$ 30 → **R$ 93 / 91,50 / 90**.
- **Código:** `src/lib/pricing/wholesale-pricing.ts:3-260`; aplicado ao ML em `POST /api/ml/items/[id]/wholesale-prices`; tela `WholesaleTab`.
- **Divergências:** DIV-18.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### PRE-10 · Calculadoras públicas

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum

**Comportamento encontrado no código**
- **Calculadora de margem (marketing):** tarifa = preço × 12% (Clássico) ou 17% (Premium), **sem tarifa fixa**; depois LUC-01 + LUC-02 com o imposto digitado. Veredito: < 0 "prejuízo", < 10% "apertada".
- **Demo das Ações do dia:** tarifa = preço × 12|17% + tarifa fixa (metade do preço abaixo de R$ 12,50; 6,25 / 6,50 / 6,75 abaixo de R$ 79); frete do vendedor a partir de R$ 79; meta 8%.
- **Código:** `src/components/marketing/MarginCalculator.tsx:27-185`; `src/lib/rotina/calculator-demo.ts:28-205` (teste `calculator-demo.test.ts`).
- **Divergências:** DIV-25.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

---

## Tributário

### TRI-01 · Regime e padrões fiscais da empresa

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/tax-report/__tests__/tax.reference.test.ts`

**Comportamento encontrado no código**
- **Configuração** (`CompanyTaxSettings`, uma por organização): regime (padrão Lucro Real), UF de origem (SP), PIS 1,65%, COFINS 7,6%, ICMS fora da base do PIS/COFINS (sim), ressarcimento de ST (sim), onde recolhe o DIFAL (`all`), alíquota efetiva do Simples (vazia).
- **Regimes:** Lucro Real é o único com motor por venda. Simples usa a alíquota manual (TRI-13). **Lucro Presumido existe no cadastro, mas não tem motor**: todo "não Simples" é tratado como Lucro Real. A tela só oferece Lucro Real e Simples. IRPJ/CSLL fora do cálculo.
- **Tabelas globais somente leitura** (mudam por migration; a API devolve 403): alíquotas internas de ICMS por UF e vigência de CBS/IBS.
- **Código:** `prisma/schema.prisma:794-826, 869-889`; `src/lib/tax-report/config.ts:3-48`; `tax-config-data.ts:19-166`; `src/app/api/tax-config/route.ts:35-97`; `src/lib/products/product-data.ts:184-237`.
- **Divergências:** DIV-30.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-02 · Alíquota interestadual de ICMS

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/tax-report/__tests__/tax.reference.test.ts`

**Comportamento encontrado no código**
- **Regra:**
  ```
  origem = destino, ou UF inválida      → 0
  produto importado (isImported)        → 4%
  origem em {SP, RJ, MG, PR, SC, RS} e destino fora desse grupo (N/NE/CO/ES) → 7%
  demais                                → 12%
  ```
- **Exemplos → resultado:** SP→RJ 12%; SP→BA 7%; RJ→ES 7%; BA→SP 12%; importado 4%; SP→SP 0.
- **Código:** `obterAliquotaInterestadual`, `src/lib/tax-report/calculators/icms-difal.ts:19-44`; grupo em `config.ts:13-20`.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-03 · ICMS na venda interna

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/tax-report/__tests__/tax.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:** `alíquotaInterna(UF) = base + FCP` da tabela `IcmsInternalRate` (UF sem linha → 0). Na venda interna: produto com ST → 0; com incentivo aplicável (TRI-04) → % do incentivo; senão a alíquota da tabela. `ICMS = round(receita × alíquota)`.
- **Tabela 2026** (migration `20261126120000_icms_internal_rates_2026`): SP 18%, RJ 20% + FCP 2%, MG 18%, BA 20,5%, PR 19,5%, MA 23%, PI 22,5%… (todas as UFs no SQL).
- **Exemplo → resultado:** SP→SP, R$ 100, compra 50 a 12% → ICMS 18, crédito 6, PIS/COFINS sobre 82 → **imposto 14,95**.
- **Código:** `icms-difal.ts:46-134`.
- **Divergências:** DIV-32.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-04 · Incentivo de ICMS por NCM

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/tax-report/__tests__/tax.reference.test.ts`

**Comportamento encontrado no código**
- **Regra:** cadastro por NCM (8 dígitos) com **% final** de ICMS na venda interna, para todos ou só contribuintes, com vigência opcional (inclusiva). Substitui base + FCP. Não afeta venda interestadual, produto com ST nem o crédito da compra (que fica integral). Produto marcado "não se aplica" fica fora.
- **Exemplo → resultado:** SP→SP com incentivo de 12% → ICMS 12, crédito 6, PIS/COFINS sobre 88 → **imposto 9,51** (sem incentivo: 14,95).
- **Código:** `src/lib/tax-incentives/resolve.ts:9-54`; `ncm.ts:6-10`; `icms-incentive-data.ts:112-120`; `icms-difal.ts:65-80`.
- **Decisão anterior (a confirmar aqui):** crédito de ICMS da compra integral mesmo com incentivo menor que a alíquota de compra (decisão do usuário registrada no README do módulo).

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-05 · DIFAL e DIFAL não recolhido

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/tax-report/__tests__/tax.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula** (venda interestadual):
  ```
  icmsInterestadual = round(receita × alíquota interestadual)
  contribuinte (CNPJ com flag):  DIFAL = 0
  não contribuinte (CPF ou sem flag): DIFAL = round(receita × max(0, alíquotaInterna(destino) − interestadual))
  icmsTotal = round(icmsInterestadual + DIFAL)
  DIFAL não recolhido = DIFAL > 0 e a empresa não recolhe naquela UF (config all / none / some)
  icmsDevido = não recolhido ? icmsTotal − DIFAL : icmsTotal
  ```
  O FCP do destino fica dentro do DIFAL. O DIFAL (mesmo não recolhido) continua fora da base do PIS/COFINS.
- **Exemplos → resultado** (R$ 100, compra 50 a 12%): SP→RJ CPF → 12 + DIFAL 10 → **18,59**; o mesmo sem recolher → **8,59**; SP→BA → 7 + DIFAL 13,5 → **17,22**; SP→RJ CNPJ contribuinte → **9,51**.
- **Código:** `icms-difal.ts:136-172, 231-243`; `compute-report.ts:80-86`; `config.ts:32-48`.
- **Decisão anterior (a confirmar aqui):** DIFAL fora da base do PIS/COFINS mesmo quando não recolhido; o README do módulo pede confirmação do contador.
- **Divergências:** DIV-24.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-06 · Crédito de ICMS na compra e ressarcimento de ST

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/tax-report/__tests__/tax.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:**
  ```
  créditoUnit = (ST e venda interna) ? 0 : round(custoNF × ICMS de compra ÷ 100)
  STrecUnit   = (ST e interestadual e ressarcimento ligado e custoComST > custoNF) ? round(custoComST − custoNF) : 0
  créditoTotal = round(créditoUnit × qtd + round(STrecUnit × qtd))
  ```
  Não há cálculo de ST devida (MVA): ST só zera o ICMS na venda interna, zera o crédito interno e gera o ressarcimento estimado na venda para outro estado.
- **Exemplos → resultado:** ST (custo NF 50, com ST 60) vendido SP→RJ → crédito 6 + ST 10 = 16 → **imposto 8,59**; o mesmo dentro de SP → ICMS 0, crédito 0 → **imposto 4,62**.
- **Código:** `src/lib/tax-report/calculators/icms-credito-compra.ts:18-82`; `src/lib/pricing/product-pricing.ts:81-118`.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-07 · PIS/COFINS não cumulativo

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/tax-report/__tests__/tax.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:**
  ```
  monofásico → tudo zero
  baseDébito  = ICMS fora da base ? max(0, receita − icmsTotal) : receita      (icmsTotal inclui DIFAL)
  débito      = round(base × PIS%) + round(base × COFINS%)
  baseCrédito = round(round(custoNF) × qtd)                                   (nunca o custo com ST)
  crédito     = round(baseCrédito × PIS%) + round(baseCrédito × COFINS%)
  líquido     = round(débito − crédito)                                        (pode ser negativo)
  ```
  Só regime não cumulativo; devoluções não entram na base.
- **Exemplo → resultado:** SP→SP, R$ 100, ICMS 18 → base 82, **débito 7,58, crédito 4,63, líquido 2,95**.
- **Código:** `src/lib/tax-report/calculators/pis-cofins.ts:12-72`; `product-pricing.ts:122-130`.
- **Divergências:** DIV-07.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-08 · Créditos de 9,25% sobre outras despesas

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/tax-report/__tests__/tax.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula** (alíquota fixa 9,25%):
  ```
  tarifa ML   = round(max(0, sale_fee da linha) × 9,25%)
  ADS         = round(round(receitaVenda ÷ receitaItemMês × gastoAdsItemMês) × 9,25%)
  frete       = round(max(0, frete do vendedor rateado na linha) × 9,25%)
  custos fixos = round(round(receitaVenda ÷ receitaMês × custosFixosCreditáveisMês) × 9,25%)
  ```
  Custos fixos: item recorrente repete o último valor (até janeiro do ano anterior); mês corrente proporcional aos dias corridos. Gasto de ADS só é lido se o mês está dentro dos 90 dias do Product Ads.
- **Exemplos → resultado:** tarifa 10 → **0,93**; frete 20 → **1,85**; ADS 200 no mês com a venda sendo 10% da receita do item → base 20, **1,85**; na venda SP→SP com tarifa 10 → imposto **14,02** (sem tarifa: 14,95).
- **Código:** `src/lib/tax-report/calculators/credito-outras-despesas.ts:6-137`; `fixed-cost-credit.ts:7, 53-149`; `enrichment/build-transacao-venda.ts:125-157`; `generate-monthly-report.ts:325-352`.
- **Divergências:** DIV-01, DIV-07, DIV-23, DIV-28.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-09 · Imposto operacional por venda

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/tax-report/__tests__/tax.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:** `imposto = round(PIS/COFINS líquido + ICMS devido − crédito de compra − créditos de 9,25%)`. É o imposto que vira o % do anúncio (TRI-10, TRI-11) e o da DRE (DRE-07).
- **Venda considerada:** pedido pago no mês; venda sem dado fiscal (sem `billing_info`) fica fora do relatório; receita = `round(qtd × unit_price)`.
- **Exemplos → resultado:** SP→SP, R$ 100, frete 20 → 2,95 + 18 − 6 − 1,85 = **13,10**; sem UF do comprador → **−1,38** (ver DIV-03).
- **Código:** `src/lib/tax-report/service/compute-report.ts:80-125, 181-183`; `imposto-operacional.ts:11-21`.
- **Divergências:** DIV-03, DIV-31.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-10 · Agregação mensal, % por anúncio e apuração

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum

**Comportamento encontrado no código**
- **Por anúncio** (chave `item:<mlItemId>` ou SKU): `% médio = round(Σ imposto ÷ Σ receita × 100)` (2 casas); `% exato` (sem arredondar) é o que a DRE usa.
- **Total do mês:** `round(PIS/COFINS líquido + ICMS/DIFAL − DIFAL não recolhido − crédito de compra − créditos 9,25%)`; KPI "Imposto do mês" = `total ÷ faturamento × 100` (sem arredondar).
- **Apuração (visão de guia):** por tributo, `líquido = round(max(0, débito − crédito))`; créditos de PIS/COFINS só os da compra; ICMS SP estimado = `max(0, Σ ICMS sem DIFAL − Σ crédito)`; DIFAL a recolher = `Σ DIFAL − Σ não recolhido`, por UF.
- **Totais diários** por anúncio e dia de SP (`dailyTotals`) alimentam TRI-11.
- **Recalcular** sem ML usa o cadastro, nivelamentos, configuração, incentivos e custos fixos de hoje; o gasto de ADS guardado é reaproveitado.
- **Código:** `aggregation/agregador-por-sku.ts:28-223`; `consolidar-apuracao.ts:18-134`; `daily-totals.ts:46-70`; `imposto-operacional.ts:41-99`; `generate-monthly-report.ts:419-498`; `report-inputs.ts:174-232`; `tax-report-staleness.ts:60-97`.
- **Testes existentes:** `agregador-por-sku.test.ts`, `consolidar-apuracao.test.ts`, `daily-totals.test.ts`, `compute-report-difal.test.ts`.
- **Divergências:** DIV-04, DIV-06.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-11 · Imposto do anúncio = últimos 30 dias

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum (depende de IO)

**Comportamento encontrado no código**
- **Fórmula:** janela = 30 dias terminando em `min(fim do mês do último relatório, hoje SP, data da busca dos pedidos)`; `imposto % = round(Σ imposto ÷ Σ receita × 100)` dos totais diários na janela, com opções de venda somadas no principal. Cada dia conta só do relatório do próprio mês. Sem venda na janela → % do mês mais recente em que o anúncio apareceu. Simples → alíquota do DAS para todos.
- **Código:** `src/lib/products/product-tax-from-report.ts:13, 62-182`; `src/lib/tax-report/service/tax-daily-totals-data.ts:94-164`.
- **Depende disto:** Produtos, Lucratividade, Ações do dia, Calculadora.
- **Teste existente:** `product-tax-from-report.test.ts` (8,94%).
- **Divergências:** DIV-08, DIV-12.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-12 · CBS/IBS (informativo)

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum

**Comportamento encontrado no código**
- **Fórmula:** `CBS = round(receita × CBS%)`, `IBS = round(receita × (IBS estadual + municipal))`, pela tabela de vigência (2026: CBS 0,9%, IBS 0,1%). **Não entra** no imposto.
- **Código:** `src/lib/tax-report/calculators/cbs-ibs.ts:12-38`; tabela `CbsIbsVigencia`.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-13 · Simples Nacional

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/simples-nacional/__tests__/simples.reference.test.ts`

**Comportamento encontrado no código**
- **Imposto usado em todo o sistema:** alíquota efetiva digitada (`simplesAliquotaEfetivaPercent`) × receita. Sem alíquota: DRE e Lucratividade tratam como "sem alíquota".
- **Anexo I (informativo):** faixa pelo RBT12 (soma dos 12 meses anteriores); `alíquota efetiva nominal = round(max(0, (RBT12 × nominal − parcela) ÷ RBT12 × 100))`; repartição do DAS = `round(DAS × % do tributo)`. Sublimite 3,6 mi; teto 4,8 mi (acima cai na faixa 6).
- **Exemplos → resultado:** RBT12 150 mil → faixa 1, **4%**; 500 mil → faixa 3, **6,73%**; DAS 1.000 na faixa 1 → **ICMS 340**.
- **Código:** `src/lib/simples-nacional/anexo-i-table.ts:14-111`; `das-calculator.ts:14-95`; `rbt12.ts:27-156`.
- **Divergências:** DIV-02.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### TRI-14 · Simulador Simples × Lucro Real

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum

**Comportamento encontrado no código**
- **Regra:** recalcula o mês como Lucro Real (ST não recuperável, ICMS fora da base) e compara com o DAS pago (`alíquota manual × receita`, sem alíquota → 0).
- **Código:** `src/lib/simples-nacional/simulate-lucro-real.ts:35-80`; `imposto-operacional.ts:118-126`.
- **Divergências:** DIV-04.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

---

## DRE

### DRE-01 · Estrutura e subtotais

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/dre/__tests__/dre.reference.test.ts`

**Comportamento encontrado no código**
- **Linhas, nesta ordem** (custos guardados negativos; ADS guardado positivo e mostrado negativo):
  ```
  (+) Total de Entrada            = round(max(0, Faturamento ML))
  (−) Custos Variáveis            = round(Canceladas + Devoluções parciais + Tarifa de devolução + Tarifa ML
                                      + Tarifas especiais + Custo produto + Impostos sobre vendas + Frete vendedor
                                      + Full envio + Full armazém + Full inconformidade + Minha Página + Afiliados
                                      − Σ custos variáveis manuais − max(0, ADS))
  (=) Margem de Contribuição      = round(Total de Entrada + Custos Variáveis)
  (−) Custo fixo                  = −Σ max(0, item)
  (=) Lucro Op. antes de Investimentos
  (−) Investimentos               = −Σ max(0, item)
  (=) Lucro Operacional
  (−) Saídas não operacionais     = −Σ max(0, item)
  (+) Entradas não operacionais   = +Σ max(0, item)
  (=) Resultado Líquido
  ```
  Não existe Receita Líquida, Lucro Bruto nem EBITDA. **%** = `round(valor ÷ Total de Entrada × 100)` (o Total de Entrada já inclui o bruto cancelado quando a visão está ligada). Esconder linhas é só exibição.
- **Exemplos → resultado:** faturamento 63.160,30, canceladas −2.034,70, tarifa −7.191,93, custo −30.091,31, imposto −11.395,19, frete −8.930,39, Full −750, ADS 4.400, variável manual 150, fixo 3.000 → **Margem −1.783,22 (−2,82%); Lucro Operacional −4.783,22**. Receita 10.000, fixo 1.000, investimento 500, saída 200, entrada 700 → **Resultado 9.000 (90%)**.
- **Código:** `computeDreTotals`, `src/lib/dre/dre-calculations.ts:879-1016`; linhas em `dre-table-rows.ts:99-374`.
- **Depende disto:** `/api/dre/*`, tela DRE, exportação CSV, Home (DRE-11).
- **Divergências:** DIV-09, DIV-22.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### DRE-02 · Faturamento e canceladas/devolvidas

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/dre/__tests__/dre.reference.test.ts`

**Comportamento encontrado no código**
- **Faturamento:** `round(Σ unit_price × qtd)` das linhas de pedidos pagos no mês (DRE-05).
- **Devolvido:** pedido pago na fatura como cancelado/devolução (CXC, CXDED…), ou com `order_request.return`, tag `returned`, pagamento `refunded`/`charged_back`, ou `not_delivered` há 30 dias ou mais.
- **Canceladas:** `−round(Σ receita de cancelados + devolvidos)` pela busca de pedidos cancelados; senão pela fatura; falha → mantém o valor anterior. Aviso quando fatura e pedidos diferem mais que `max(R$ 50, 10%)`.
- **Visão com cancelados:** soma o bruto dos cancelados ao Faturamento, e a linha Canceladas o abate; efeito líquido = pago − devolvido.
- **Exemplo → resultado:** faturamento 1.000, canceladas −150, bruto cancelado 100 → **Faturamento exibido 1.100**, Canceladas −150.
- **Código:** `src/lib/dre/dre-month-data.ts:643-675, 1164-1379`; `api.ts:314-382`; `applyDreIncludeCancelledView`, `dre-calculations.ts:1027-1050`.
- **Divergências:** DIV-31.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### DRE-03 · Classificação da fatura do ML e sinais

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/dre/__tests__/dre.reference.test.ts`

**Comportamento encontrado no código**
- **Classificação** (por subtipo e rótulo, nesta ordem): PADS → ADS; CVAF/BVAF → Afiliados; CESM/BESM → Minha Página; CXDED/CDSDB/BXDED/BDSDB → Tarifa de devolução; CDIFAL/BDIFAL → DIFAL (DRE-08); CDLIT/BDLIT → Tarifas especiais; CFCB* → Full envio; CFWA/CFWARE/CFBA → Full armazém; CFPB → Full inconformidade; CXC → Canceladas; CV*/COM → Tarifa ML; CFFE/CFFI/CXD/SHP/frete → Frete vendedor; bônus BF*/reputação → Frete (crédito); bônus BV*/BXD de tarifa → Tarifa ML (crédito); "devol/reembol/parcial" → Devoluções parciais; CFONPN/BFONPN/CCMP (parcelamento pago pelo comprador) → ignorado; resto → aviso "não mapeado".
- **Sinais:** cobrança subtrai `|valor|`; bônus soma `|valor|`; **devolução parcial sempre soma**.
- **Fatura × detalhes:** se um lado é 0, vale o outro; senão o de maior valor absoluto.
- **Sem fatura:** estimativa por `listing_prices` e cotação de frete × qtd.
- **Exemplos → resultado:** tarifa −100 com cobrança 12,50 → **−112,50**; com bônus 12,50 → **−87,50**; devolução parcial −25,41 → **+25,41**.
- **Código:** `classifyMlBillingEntry` e `applyBillingLineAmount`, `src/lib/mercadolibre/billing-shared.ts:151-352`; `billing-details.ts:341-771`; `dre-month-data.ts:459-641`.
- **Divergências:** DIV-05.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### DRE-04 · Planilha Por Vendas (conciliação)

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/dre/__tests__/dre.reference.test.ts`

**Comportamento encontrado no código**
- **Tarifa → linha** (nome normalizado, exato): custo por vender / cobrar / taxa de recebimento / tarifa de venda → Tarifa ML; armazenamento Full e estoque antigo → Full armazém; inconformidade → Full inconformidade; coleta Full → Full envio; manutenção da Minha Página → Minha Página; afiliados → Afiliados; tarifas de envio → Frete vendedor; tarifa de devolução → Tarifa de devolução. "Cancelamento da X" → crédito na linha X. Product Ads, mclicks e parcelamento são ignorados; empréstimo → não operacional (fora); nome desconhecido → fora, com aviso. Valor = `crédito ? |líquido| : −|líquido|`.
- **Frete pago pelo comprador:** por envio, `abate = round(min(maior frete pago pelo comprador, max(0, frete cobrado)))`, somado ao Frete vendedor.
- **A planilha nunca governa:** Custo produto, Impostos, ADS, Full envio, Faturamento, Canceladas, Devoluções parciais. Tarifas especiais sai sempre (0 quando não há).
- **Exemplos → resultado:** tarifa de venda 19,26 → **Tarifa ML −19,26**; frete 17,94 com 10,99 pago pelo comprador → **Frete vendedor −6,95**; DIFAL 7 → Tarifas especiais **−7** no Simples, fora (no imposto) no Lucro Real com `all`.
- **Código:** `src/lib/dre/reconciliation/fee-name-mapping.ts:11-99`; `aggregate.ts:110-247`; `dre-calculations.ts:226-234`.
- **Decisão anterior (a confirmar aqui):** frete pago pelo comprador abatido do Frete vendedor (2026-11).

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### DRE-05 · Competência e guarda de mês errado

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum (depende de IO)

**Comportamento encontrado no código**
- **Data que decide o mês:** receita, custo, imposto e canceladas pelo `date_closed` (BASE-02), não pela data de pagamento ou liberação. Tarifas da fatura: o ciclo da fatura se ele coincide com o mês civil; senão os detalhes de 3 ciclos filtrados pelos pedidos pagos do mês. Full armazém, Minha Página, Afiliados e Devoluções parciais ficam no ciclo da fatura. ADS pelo intervalo de dias do Product Ads (SP). Full envio por `shippedAt`. Custos manuais pelo mês lançado.
- **Guarda de mês errado:** a planilha passa se pelo menos metade das linhas com data é do mês escolhido; senão erro `wrong_month` com o mês predominante. Mês futuro é recusado.
- **Código:** `src/lib/mercadolibre/revenue-periods.ts:108-158`; `billing-details.ts:614-652`; `dre-month-data.ts:968-1049`; `reconciliation/sheet-period.ts:14-41`.
- **Testes existentes:** `reconciliation.test.ts:729-757`, `revenue-periods.test.ts`, `paid-order-lines.test.ts`.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### DRE-06 · Sync, merge e ciclo da conciliação

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum (depende de IO)

**Comportamento encontrado no código**
- **Sync:** monta o mês novo; linhas indisponíveis (ADS, Canceladas, linhas só da fatura sem fatura, Full sem relatório) mantêm o último valor sincronizado; a conciliação anterior é reaplicada por padrão; edições manuais pedidas sobrepõem tudo. Auditoria por linha com tolerância `max(R$ 1, 0,5%)`.
- **Conciliação:** prévia (só linhas governadas; diferença < 0,005 = confere) → confirmar (linhas que conferem + aceitas; grava o valor da planilha e marca o mês conciliado) → descartar (remove a marca; valores ficam). Importação confirmada antiga vira `superseded`.
- **Status do mês:** `review` > `reconciled` > `none`.
- **Edição manual:** grava `round(valor)` e guarda a base do sync para "restaurar".
- **Código:** `src/app/api/dre/sync/route.ts`; `dre-calculations.ts:459-778`; `dre-month-data.ts:723-1621`; `reconciliation/reconciliation-data.ts:170-466`; `reconciliation/diff.ts:27-87`; `dre-year-data.ts:157-195`; `dre-line-audit.ts:73-99`.
- **Testes existentes:** `dre-calculations.test.ts`, `diff.test.ts`, `dre-line-audit.test.ts`.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### DRE-07 · Imposto sobre vendas

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/dre/__tests__/dre.reference.test.ts`

**Comportamento encontrado no código**
- **Fórmula:**
  ```
  % do anúncio: Simples → alíquota do DAS; senão % exato do Tributário (TRI-10) do mês ou do mais recente anterior
               (até 12 relatórios), por mlItemId → SKU → média dos componentes do kit (ponderada pelo custo)
  imposto da linha = receita × % ÷ 100          (sem arredondar; % negativo permitido)
  imposto do mês   = round(Σ linhas ativas)      (canceladas e devolvidas ficam fora)
  linha da DRE     = imposto do mês > 0 ? −imposto do mês : 0      (piso zero no mês)
  ```
  Anúncio sem % → imposto 0 e sinalizado. Ponte com o Tributário: `outros = DRE − (relatório − devolvidas)`, fecha se `|outros| ≤ max(R$ 5, 0,5%)`. Recalcular o Tributário atualiza a DRE com prévia antes.
- **Exemplos → resultado:** 10% de 1.000 + 12,3456% de 100 → **112,35**; 10% de 100 + (−2%) de 100 → **8**; só −2% de 500 → **−10 no cálculo, linha 0**; Simples 6,5% de 1.000 → **65**.
- **Código:** `computeDreSalesTax` e `resolveDreTaxRate`, `src/lib/dre/dre-sales-tax.ts:57-338`; `dre-sales-tax-data.ts:16-130`; `dre-month-data.ts:1673-1806`.
- **Decisão anterior (a confirmar aqui):** imposto da DRE vem do Tributário, com prévia antes de recalcular (2026-10).
- **Divergências:** DIV-12, DIV-13.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### DRE-08 · DIFAL cobrado pelo ML

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** `src/lib/dre/__tests__/dre.reference.test.ts`

**Comportamento encontrado no código**
- **Regra:** `conta como tarifa = Simples ou a empresa não recolhe o DIFAL em todos os estados`. Conta → soma em Tarifas especiais (sync e planilha). Não conta (Lucro Real com `all`) → fica fora, com aviso (o DIFAL já está no % de imposto).
- **Exemplos → resultado:** Simples → tarifa; Lucro Real `all` → fora; `none` ou `some` → tarifa.
- **Código:** `mlDifalCountsAsFee`, `src/lib/dre/dre-calculations.ts:245-250`; `dre-month-data.ts:1261-1280`; `reconciliation/aggregate.ts:213-217`.
- **Decisão anterior (a confirmar aqui):** DIFAL do ML por regime (2026-10/11).
- **Divergências:** DIV-24.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### DRE-09 · Custo do produto (CMV)

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum (depende de IO)

**Comportamento encontrado no código**
- **Fórmula:** `Custo produto = custo > 0 ? −round(Σ qtd × custo unitário) : 0`, só linhas ativas (canceladas e devolvidas aparecem só como anotação).
- **Custo unitário, por linha:** nivelamento do anúncio principal → nivelamento do próprio anúncio (no dia de SP da venda) → cadastro por `mlItemId` → por SKU → kit sem SKU (soma dos componentes, todos precisam existir) → sem custo (0, contado e avisado). O custo é LUC-04 **sem os custos extras**.
- **Código:** `computeErpCostsForLines`, `src/lib/dre/dre-month-data.ts:236-451, 1464-1486`; `dre-product-cost-leveling-shared.ts:184-264`; `product-pricing.ts:184-199`.
- **Divergências:** DIV-10, DIV-11.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### DRE-10 · Custos manuais (fixo, investimento, não operacional)

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum

**Comportamento encontrado no código**
- **Regra:** itens manuais em quatro grupos (variável, fixo, investimento, saída/entrada não operacional), valores positivos; só valores > 0 entram. Item recorrente repete o valor nos meses seguintes até dezembro (e vem do dezembro anterior). Mês sem sync com algum valor manual > 0 ganha totais com as linhas do ML em 0.
- **Código:** `src/lib/dre/dre-fixed-costs.ts:11-63`; `dre-year-data.ts:394-473`.
- **Divergências:** DIV-21.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

### DRE-11 · Total do ano e Home

**Status:** PENDENTE DE VALIDAÇÃO · **Última validação:** — · **Teste de referência:** nenhum

**Comportamento encontrado no código**
- **Ano (lib):** linhas somadas mês a mês com arredondamento em cada passo; ADS somado sem arredondar; itens manuais somados por item nos 12 meses; depois DRE-01.
- **Home:** totais do último mês sincronizado (Margem, Lucro Operacional, Resultado Líquido) e série de 12 meses; mesmos totais da DRE (projeção enxuta).
- **Código:** `buildYearTotals`, `src/lib/dre/dre-year-data.ts:921-1064`; `sumYearLineAmounts`, `dre-calculations.ts:1052-1078`; `src/lib/home/dashboard/home-widget-data.ts:52-101`.
- **Divergências:** DIV-20, DIV-21.

**Regra oficial confirmada:** —
**Histórico:** 2026-11-30 · mapeada do código, sem alteração.

---

## Divergências conhecidas

Cada uma espera decisão do responsável pelo produto. Até lá o comportamento atual vale e, quando há teste de referência, está travado com o comentário `DIV-xx`. Corrigir uma = mudar regra = protocolo completo.

### Possíveis erros com efeito em número

#### DIV-01 · Crédito de 9,25% sobre a tarifa do ML ignora a quantidade
- **Hoje:** o Tributário usa o `sale_fee` da linha do pedido sem multiplicar pela quantidade (`build-transacao-venda.ts:154-157`). A Lucratividade trata o `sale_fee` como **por unidade** (conferido em pedidos reais em out/2026, `period-sales-aggregate.ts:51-55`).
- **Impacto:** linha com 2+ unidades credita menos e o imposto fica maior. 2 un. com tarifa 10 cada: crédito 0,93 em vez de 1,85. Afeta TRI-08, TRI-10, TRI-11 e, por elas, a margem e a DRE.
- **Regras:** TRI-08. **Teste:** `tax.reference` ("DIV-01").

#### DIV-02 · Repartição do DAS nas faixas 5 e 6
- **Hoje:** as faixas 5 e 6 do Anexo I têm a mesma repartição (IRPJ 8,5 / CSLL 7,5 / COFINS 20,55 / PIS 4,6 / CPP 23,25 / ICMS 35,5), que soma 99,9% (`anexo-i-table.ts:75-104`).
- **Impacto:** só a quebra informativa do DAS por tributo (o imposto usado é a alíquota manual). Conferir com a tabela oficial da LC 123/2006, Anexo I.
- **Regras:** TRI-13. **Teste:** `simples.reference` ("DIV-02").

#### DIV-03 · Venda sem UF do comprador: crédito sem débito
- **Hoje:** sem UF, não há ICMS de saída (`calcularIcmsDifal` devolve null), mas a venda é tratada como interna para o crédito, que entra inteiro (`compute-report.ts:92-98`). UF fora da tabela → alíquota interna 0.
- **Impacto:** R$ 100 com compra de 50 a 12%: imposto **−1,38** em vez de ~14,95 a 18,59. Reduz o % do anúncio e o imposto da DRE.
- **Regras:** TRI-09. **Teste:** `tax.reference` ("DIV-03").

#### DIV-04 · Simulador Simples × Lucro Real sem créditos no total
- **Hoje:** o total do mês do simulador usa `PIS/COFINS líquido + ICMS/DIFAL − DIFAL não recolhido`, sem crédito de ICMS da compra nem créditos de 9,25% (`imposto-operacional.ts:118-126`, `simulate-lucro-real.ts:75`). O % por SKU do mesmo simulador inclui os créditos (`:80`).
- **Impacto:** o Lucro Real simulado sai mais caro do que o Tributário calcularia; a comparação pende para o Simples.
- **Regras:** TRI-14, TRI-10.

#### DIV-05 · Devolução parcial sempre soma na DRE
- **Hoje:** toda linha da fatura classificada como devolução parcial soma `+|valor|`, mesmo quando é cobrança (`billing-shared.ts:324-326`).
- **Impacto:** se o ML debita o vendedor numa devolução parcial, a DRE mostra crédito: a margem sobe em vez de cair. Precisa conferir na fatura real o que essas linhas são.
- **Regras:** DRE-03. **Teste:** `dre.reference` ("DIV-05").

#### DIV-06 · Virada de mês no Tributário
- **Hoje:** o relatório por período filtra por `orderDate.slice(0,10)` (data com fuso −04:00 do ML) e não deduplica a venda da virada que aparece nos dois meses (`period-report.ts:17-20`; exportação Excel igual, `export-sku-sales-excel.ts:52`). O total mensal (`porSku`, `consolidado`), que alimenta o % exato da DRE, também não deduplica; só os totais diários fazem isso (`tax-daily-totals-data.ts:114`).
- **Impacto:** venda da virada contada duas vezes em período de dois meses; dia errado para vendas entre 23h e 0h de SP.
- **Regras:** TRI-10, BASE-02.

#### DIV-07 · Monofásico recebe créditos de 9,25%
- **Hoje:** produto monofásico tem PIS/COFINS zerado, mas ainda recebe os créditos de 9,25% sobre tarifa, ADS, frete e custos fixos (`compute-report.ts:99-108`, `pis-cofins.ts:15-31`).
- **Impacto:** R$ 100 SP→SP com tarifa 10: imposto 11,07 (o crédito de 0,93 abate). Confirmar com o contador se há direito ao crédito.
- **Regras:** TRI-07, TRI-08. **Teste:** `tax.reference` ("DIV-07").

#### DIV-08 · Lucratividade no período usa custo e imposto de hoje
- **Hoje:** vendas passadas usam o custo do cadastro atual e o % de imposto dos últimos 30 dias de hoje (`financial-evaluation-data.ts:797, 1374+`).
- **Impacto:** a margem de um período antigo muda quando o custo ou o imposto muda hoje; diverge da DRE do mesmo mês.
- **Regras:** LUC-08, TRI-11.

### Definições diferentes entre módulos (decidir qual é a oficial)

#### DIV-09 · "Margem de contribuição" com três sentidos
- **Hoje:** Lucratividade, Ações do dia e Calculadora: por unidade, **antes** de ADS (LUC-01). DRE (e Home): mensal, **depois** de ADS, canceladas, devoluções, Full, tarifas especiais e custos variáveis manuais (DRE-01). Tributário: "margem operacional" sem tarifa, frete nem ADS (LUC-11).
- **Impacto:** o mesmo nome mostra números que não fecham entre telas.

#### DIV-10 · Custos extras entram em umas contas e não em outras
- **Hoje:** entram na Lucratividade, Ações do dia, Calculadora, CMV do Tributário e custo de lote do estoque. Ficam **fora** do Custo produto da DRE (`dre-month-data.ts:378`), do inventário (`inventory-stock-report.ts:219-235`) e do capital de giro.
- **Regras:** LUC-04, DRE-09, LUC-11.

#### DIV-11 · Custo da venda no tempo
- **Hoje:** DRE usa o custo nivelado na data da venda; Lucratividade no período usa o cadastro atual; o PEPS não é lido por venda, só reescreve o cadastro quando o lote acaba.
- **Regras:** LUC-06, LUC-08, DRE-09.

#### DIV-12 · % de imposto: mês exato × 30 dias arredondado
- **Hoje:** DRE usa o % exato (sem arredondar) do relatório do mês, com piso zero no total do mês. Lucratividade, Produtos, Ações do dia e Calculadora usam o % dos últimos 30 dias com 2 casas, negativo permitido por anúncio.
- **Regras:** TRI-10, TRI-11, DRE-07.

#### DIV-13 · Kit: qual % de imposto vale
- **Hoje:** a DRE usa o % do próprio anúncio do kit e só depois a média dos componentes (`dre-sales-tax.ts:66-87`); a Lucratividade sempre usa a média dos componentes, mesmo com % próprio (`financial-evaluation-data.ts:433-455`). No sync da DRE a média pondera pelo custo nivelado; no recálculo, pelo custo do cadastro.
- **Regras:** LUC-05, DRE-07.

#### DIV-14 · Frete Flex zerado só no período da Lucratividade
- **Hoje:** só o modo período zera o frete das vendas Flex. Preço de hoje, Ações do dia, Calculadora, buscas de preço mínimo e a estimativa da DRE usam a cotação cheia. A detecção de Flex também difere entre a linha (só envios de estoque próprio; falha = não Flex) e o painel (todos os envios, até 1.500).
- **Regras:** LUC-08, LUC-10.

#### DIV-15 · Preço mínimo: dois algoritmos
- **Hoje:** Lucratividade usa bisseção que ignora faixas de frete, 8 iterações (PRE-02); Ações do dia e Calculadora usam a busca por faixas, 10 iterações (PRE-03). Perto do limiar de frete (~R$ 79) podem dar mínimos diferentes. Comparações com a meta também diferem (simulador `≥ meta − 1e-9`; buscas `≥ meta`; regras `< meta`).
- **Regras:** PRE-02, PRE-03.

#### DIV-16 · Metas diferentes por tela
- **Hoje:** Lucratividade: 6% de contribuição, salva no navegador, 0..100 (`useTargetMargin.ts:9-10`). Ações do dia e Calculadora: 2% após ADS, por organização com ajuste por anúncio, −20..100. Demo: 8%. Calculadora pública: veredito em 10%.
- **Regras:** PRE-07, LUC-09.

#### DIV-17 · ADS com gasto e sem venda
- **Hoje:** Lucratividade trata o TACOS como 0 (após ADS = MC) e ainda inclui o anúncio na média após ADS. Ações do dia, simulador e pisos caem para a MC e sinalizam "gasto sem venda".
- **Regras:** LUC-02, LUC-09, PRE-07.

#### DIV-18 · Atacado × venda B2B real
- **Hoje:** o preço de atacado considera imposto 0 e a tarifa e o frete do varejo, sem ADS (PRE-09). A venda B2B real na Lucratividade paga o imposto cheio e a tarifa real (LUC-10). A margem-alvo do atacado parte da MC do varejo, que já tem imposto.
- **Regras:** PRE-09, LUC-10. **Teste:** `margin.reference` ("DIV-18").

#### DIV-19 · PMA com regras diferentes no alerta da Home
- **Hoje:** `belowPmaBy` tolera meio centavo; o alerta da Home compara estrito (`preço ≥ PMA`), filtra `Product.active`, ignora opções de venda e não busca por SKU (`pma-alert-data.ts:63-96`). A busca da Lucratividade não filtra `active` nem `needsCostReview`.
- **Regras:** PRE-04.

#### DIV-20 · DRE: totais recalculados fora da lib
- **Hoje:** a coluna do ano na tela (`DreYearTable.tsx:1306-1432`) e o CSV (`dre-export-csv.ts:60-127`) somam os meses sem o arredondamento por passo da lib. Gráfico de pizza e tendência calculam % na tela. Home: o card mostra Lucro Operacional e a linha mostra Resultado Líquido.
- **Regras:** DRE-11.

#### DIV-21 · Custo fixo recorrente nos meses futuros
- **Hoje:** item recorrente é projetado até dezembro, e o total do ano soma os 12 meses mesmo com poucos meses sincronizados (`dre-fixed-costs.ts:57-63`, `dre-year-data.ts:938-945`).
- **Regras:** DRE-10, DRE-11.

#### DIV-22 · Textos de metodologia da DRE divergem do código
- **Hoje:** `dre-table-rows.ts:117` diz que o bruto cancelado **e devolvido** é somado (só o cancelado é); `:179` diz DIFAL em Especiais "só no Simples" (também no Lucro Real fora de `all`); `:190` descreve o corte de devolução só por CXC; `:201` diz "% (ICMS/ST)" (é PIS/COFINS + ICMS/DIFAL − créditos).
- **Regras:** DRE-01, DRE-02, DRE-07, DRE-08.

#### DIV-23 · Créditos de 9,25% com alíquota fixa
- **Hoje:** os créditos sobre tarifa, ADS, frete e custos fixos usam a constante 0,0925; não seguem o PIS/COFINS configurado, que o crédito da compra segue.
- **Regras:** TRI-08.

#### DIV-24 · DIFAL no modo "alguns estados" pode contar duas vezes
- **Hoje:** com `some`, o DIFAL cobrado pelo ML vira tarifa e o Tributário também calcula DIFAL nas UFs marcadas (reconhecido no README da DRE). Com `all`, o DIFAL do ML só gera aviso.
- **Regras:** DRE-08, TRI-05.

#### DIV-25 · Calculadoras públicas diferentes entre si
- **Hoje:** a calculadora do marketing não tem tarifa fixa; a demo tem.
- **Regras:** PRE-10.

#### DIV-26 · Margem após ADS com TACOS nulo e gasto
- **Hoje:** o R$ desconta o custo de ADS por unidade, o % não (desconta TACOS 0). Fora desse caso, o % e o R$ podem diferir em centavos porque o % é em pontos e o R$ usa a dedução arredondada.
- **Regras:** LUC-02. **Teste:** `margin.reference` ("DIV-26").

#### DIV-27 · Fórmula de imposto antiga ainda calculada
- **Hoje:** `computePricingTaxPercent` (ICMS de venda + PIS/COFINS) é calculada e não é usada, mas um ICMS de venda negativo no cadastro faz o custo do produto ficar vazio (`product-pricing.ts:133-172`). `CompanyTaxSettings.pisCofinsPercent` duplica PIS + COFINS. O índice por SKU usa o SKU cru, e a busca usa o normalizado (`product-data.ts:298`).
- **Regras:** LUC-04, TRI-01.

#### DIV-28 · Crédito de ADS depende de regerar ou recalcular
- **Hoje:** regerar um mês mais antigo que 90 dias zera o crédito de ADS (a API não responde); recalcular reaproveita o gasto guardado.
- **Regras:** TRI-08.

#### DIV-29 · Exemplo de custo com IPI: 12,49 × 12,50
- **Hoje:** o exemplo original do usuário dizia "11,90 + IPI 5% = 12,49"; o código dá 12,50 (11,90 × 1,05 = 12,495, arredondado para cima). O teste antigo tem o nome com 12,49 e afirma 12,50.
- **Regras:** LUC-04, BASE-01. **Teste:** `margin.reference` ("DIV-29").

#### DIV-30 · Lucro Presumido sem motor
- **Hoje:** o regime existe no banco e na validação da API, mas não há cálculo; todo "não Simples" vira Lucro Real e gerar o relatório lança erro.
- **Regras:** TRI-01.

#### DIV-31 · Receita da venda: Tributário × DRE
- **Hoje:** o Tributário arredonda a receita por linha e usa quantidade 1 quando falta; a DRE soma sem arredondar e lê quantidade em texto.
- **Regras:** TRI-09, DRE-02.

#### DIV-32 · Tabela de ICMS sem vigência
- **Hoje:** `IcmsInternalRate` não tem data de vigência; recalcular um mês antigo usa a alíquota de hoje.
- **Regras:** TRI-03.

---

## Histórico do documento

| Data | Mudança |
|---|---|
| 2026-11-30 | Criação: mapeamento do comportamento atual (48 regras, 32 divergências), testes de referência e protocolo. Nenhuma regra alterada; todas pendentes de validação. |
