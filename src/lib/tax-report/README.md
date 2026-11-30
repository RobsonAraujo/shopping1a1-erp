# Relatório Tributário Mensal

> Regras protegidas deste módulo: TRI-01 a TRI-12 em [`docs/CORE_BUSINESS_RULES.md`](../../../docs/CORE_BUSINESS_RULES.md), a fonte oficial da fórmula. Mudança que altera resultado segue o protocolo de [`.claude/rules/nucleo-financeiro.md`](../../../.claude/rules/nucleo-financeiro.md).

Módulo de apuração fiscal por venda (Mercado Livre) para **Lucro Real** — PIS/COFINS não-cumulativo e ICMS/DIFAL.

## Base legal (resumo)

| Imposto | Fundamento |
|---------|------------|
| PIS/COFINS não-cumulativo | Leis 10.637/2002 e 10.833/2003 |
| Exclusão do ICMS da base PIS/COFINS | RE 574.706 (STF) — parâmetro `excludeIcmsFromPisCofinsBase` |
| Alíquotas interestaduais | Resolução do Senado nº 22/1989 e nº 13/2012: 7% só da origem Sul/Sudeste (exc. ES) para N/NE/CO/ES; 12% em qualquer outra combinação; 4% importado >40% |
| DIFAL | EC 87/2015 |
| CBS/IBS (informativo) | LC 214/2025 |

## Estrutura

```
src/lib/tax-report/
  calculators/     # Funções puras (testáveis)
  ml/              # Pedidos + billing_info ML
  enrichment/      # TransacaoVenda
  service/         # Pipeline + snapshot
  tax-config-data.ts
```

## Tabelas configuráveis (sem deploy)

- **ICMS interno + FCP**: `icms_internal_rates` — tabela global, só leitura em `/dashboard/configuracoes-tributarias`; muda só por migration (a API recusa edição com 403)
- **CBS/IBS por ano**: `cbs_ibs_vigencia`
- **Empresa**: `company_tax_settings` (regime, UF origem, PIS/COFINS)

## Contribuinte ICMS

O status de contribuinte ICMS vem do campo `taxpayer_type` do `billing_info` do Mercado Livre.

- CNPJ com `taxpayer_type` no ML → contribuinte ou não conforme o valor
- CNPJ sem dado do ML → `contribuinteIcms: null` → tratado como **não contribuinte** no cálculo (DIFAL)

## Pedidos considerados

- Status **`paid`** apenas (`date_closed` no fuso `America/Sao_Paulo`)
- Cancelados ficam fora (só pedidos `paid`); devolução pós-entrega que continua `paid` **entra** — o DRE tira essas vendas, e a conta de conferência do imposto mostra a diferença
- Sem `billing_info`: marcado `dadosFiscaisIndisponiveis`, excluído dos totais (override manual via snapshot futuro)

## Snapshot mensal

- `POST /api/reports/monthly-tax` gera e persiste
- `POST` com `stream: true` envia progresso via SSE (`text/event-stream`). O evento `complete` não traz o relatório (o cliente recarrega via `GET`); traz só `dreFollowUp`, o imposto do DRE do mês, que acompanha.
- `GET /api/reports/monthly-tax?year=&month=` lê o snapshot e devolve também `reportStatus` (`loadTaxReportScreen`):
  - o que está salvo (é o que o DRE usa);
  - se a tela recalculou algo diferente;
  - desatualização (`taxReportStaleness`);
  - se o DRE do mês usa esta versão.
- `force: true` no POST recalcula buscando os pedidos no ML
- `mode: "recompute"` recalcula **sobre as vendas salvas**, sem ML (`recomputeTaxReportFromSavedSales`): cadastro, nivelamento, configuração e custos fixos atuais. A versão (`meta.geradoEm` = `generatedAt`) muda; a data dos pedidos (`meta.pedidosBuscadosEm`) não.
- `mode: "preview"` faz o mesmo cálculo sem gravar e devolve antes → depois, inclusive do imposto do DRE. A tela sempre mostra essa prévia antes de confirmar: recalcular um mês passado usa o cadastro e a configuração **de hoje** e pode mudar bastante o número.
- **Uma versão só.** O reparo de relatórios antigos (`repairTaxReportPayload`) é só de exibição e usa os mesmos insumos do recálculo (`report-inputs.ts`). Antes ele zerava os créditos de Ads e de custos fixos. Quando o número da tela difere do salvo, o banner oferece "Salvar recálculo".
- **Fechado × incompleto:** mês fechado com pedidos buscados antes do fechamento (ex.: 10/09 para setembro) pede "Recalcular" (completo). Buscados depois do fechamento, está atualizado. Mês em andamento é só informativo.
- **% médio do mês:** `consolidado.impostoOperacionalTotal` ÷ faturamento, a média ponderada pelo valor das vendas. Aparece como KPI "Imposto do mês" e no total da tabela por SKU. Relatórios antigos somam o `porSku` na leitura (`impostoOperacionalTotalRelatorio`).
- **Persistência:** vendas detalhadas ficam em `porSku[].transacoes`; `transacoes` na raiz do JSON salvo fica vazio (menor volume no banco)
- **Imposto dos anúncios (Produtos/Lucratividade):** cada gravação salva também `daily_totals` (receita e imposto operacional por dia × anúncio, `aggregation/daily-totals.ts`). `loadProductTaxRolling30d` soma no Postgres os 30 dias que terminam no último dia buscado no Tributário (limitado ao fim do mês e a hoje) e só traz um número por anúncio. Anúncio sem venda na janela usa o % do mês mais recente em que vendeu. Cada dia conta pelo snapshot do próprio mês (a última hora do mês vem nos dois). O DRE não usa isso: cada mês do DRE usa o % do próprio mês. Snapshots antigos: `scripts/backfill-tax-daily-totals.ts`.
- **Performance:** custos de produto carregados em batch (`loadCustoBySkuMap`); rota com `maxDuration = 300` (Vercel)
- **ICMS vs DIFAL:** consolidado e tabela por venda separam ICMS (origem) e DIFAL (UF destino); total em `icmsDifalTotal`
- **Apuração:** consolidado expõe `apuracao` com débito/crédito/líquido (PIS, COFINS, ICMS) e DIFAL por UF; crédito PIS/COFINS na base NF entrada; crédito ICMS de `purchaseIcmsPercent`
- **ICMS saída interna:** com `hasIcmsSt`, 0%. Sem ST, usa o incentivo fiscal do NCM do produto quando houver (`TransacaoVenda.incentivoIcms`, o % final já com o incentivo, ver [tax-incentives](../tax-incentives/README.md)); senão, a tabela da UF (base + FCP). `saleIcmsPercent` do cadastro é legado e não entra no cálculo

## DIFAL não recolhido

Configuração da empresa em Configurações fiscais (`CompanyTaxSettings.difalCollection`): recolho em todos os estados (`all`, o padrão e a lei), em nenhum (`none`) ou só nos marcados (`some`, `difalCollectedUfs`).

- Na venda interestadual a não contribuinte para uma UF em que a empresa não recolhe, o motor calcula o DIFAL e marca `icmsDifal.difalNaoRecolhido` (`compute-report.ts`).
- O DIFAL marcado **sai do imposto operacional**: todo cálculo de imposto usa `icmsDevido(icms)`, nunca `icmsTotal` direto. Isso inclui a venda, o agregado por SKU, o `daily_totals`, o consolidado, a apuração e o painel da venda.
- Venda interna, venda B2B, ICMS interestadual e crédito da compra não mudam.
- O PIS/COFINS também não muda: o DIFAL continua fora da base (`icmsDestacadoParaBase`), por decisão do usuário (STJ, Tema 1.372). É a opção mais agressiva; confirmar com o contador.
- O total à parte fica em `consolidado.difalNaoRecolhidoTotal` e em `apuracao.difalNaoRecolhidoEstimado`, e a tela mostra "Fora do imposto: DIFAL não recolhido" embaixo do imposto do mês.

**Exemplo** (`service/__tests__/compute-report-difal.test.ts`): venda SP→RJ para CPF de R$ 100, compra de R$ 50 a 12%. Recolhendo, o imposto é R$ 18,59 (ICMS 12 + DIFAL 10 − 6). Sem recolher, R$ 8,59, exatamente o DIFAL a menos.

**Quando o número muda:**
- O snapshot grava a configuração usada (`meta.difalRecolhimento`, `difalCollectionKey`; ausente = `all`).
- Mês calculado com outra configuração ganha o motivo `config` no staleness ("Atualizar cálculo", sem ML).
- Não há vigência: recalcular um mês antigo usa a configuração de hoje.
- No DRE, o DIFAL cobrado pelo ML passa a ser Tarifas especiais quando a empresa não recolhe em todos os estados (ver `src/lib/dre/README.md`).

O DIFAL é devido por lei (EC 87/2015, LC 190/2022; STF Tema 1.266). Não recolher é passivo; por isso o padrão é `all` e o não recolhido fica visível.

## Nivelamento de custo

O nivelamento do DRE guarda o histórico do cadastro do produto por período: custo NF, ICMS da compra, ST, IPI, monofásico, importado. Na data da venda (dia civil em São Paulo, casando por anúncio), ele vale no lugar do cadastro atual nos créditos da compra e no custo (`resolveCustoDaVenda`, `enrichment/aplicar-nivelamento.ts`). A venda fica marcada `custoFonte: "nivelamento"`. Campos não informados em nivelamentos antigos usam o cadastro atual. Nivelamento alterado depois do cálculo marca o mês como desatualizado ("Atualizar cálculo", sem ML).

## Limitações conhecidas

- Apenas **Lucro Real** na v1
- Alíquotas internas: modais de 2026 (migration `20261126120000_icms_internal_rates_2026`); revisar a cada mudança de lei estadual. A tabela não tem vigência: recalcular um mês anterior a uma mudança usa a alíquota atual
- CBS/IBS 2026: informativo, compensado com PIS/COFINS no mesmo período
- O DRE aplica o % por anúncio deste relatório à receita sem canceladas/devolvidas (ver `src/lib/dre/README.md` → Imposto sobre vendas); vendas devolvidas não são abatidas aqui (o relatório é por venda paga)

## Multi-tenant

Migração concluída — estado atual deste módulo:

| Aspecto | Estado |
|---------|--------|
| Snapshot mensal (`TaxReportMonthSnapshot`) | `organizationId` + `sellerId` + ano/mês (`sellerId` mantido — útil se uma org tiver >1 seller ML) |
| Config fiscal (`CompanyTaxSettings`) | Uma linha por `organizationId`, `@@unique([organizationId])` — sem singleton |
| CMV / produtos (`Product`) | PK é `mlItemId` (identidade = anúncio ML), escopado por `organizationId`; `sku` é só espelho de exibição |
| ICMS interno (`IcmsInternalRate`) | Global (tabela nacional, PK `uf`) — sem override por org implementado |
| Geração | `generateMonthlyTaxReport` resolve o seller a partir da sessão/organização via `requireOrganization()` |

Modelo completo e convenções para código novo: [`docs/architecture/tenant-data-model.md`](../../../docs/architecture/tenant-data-model.md).

## Testes

```bash
node --import tsx --test src/lib/tax-report/**/*.test.ts
```
