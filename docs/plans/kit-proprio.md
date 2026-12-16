# Kit próprio: estoque contado pelo componente

> Material de pesquisa e plano para a feature, levantado em 15/12/2026, sem nenhuma linha de código escrita. Antes de começar, confira se os arquivos e as linhas citados ainda batem: o código pode ter mudado.

---

## 1. Os problemas que estamos resolvendo

1. **Entrada de mercadoria dividida à mão.** Quando chegam 500 máscaras, hoje é preciso decidir na hora da entrada quanto vai para o anúncio da máscara, quanto para o kit A e quanto para o kit B. Cada kit próprio tem saldo separado na Maipo.
2. **A divisão no sistema não bate com a operação.** Na prática, ninguém monta kit antes. O kit só é montado quando vai para o Full ou quando sai uma venda Flex/Agência. Até lá, na prateleira, é tudo máscara solta e item solto.
3. **O alerta de compra erra o produto que está acabando.** Compras e Kanban olham cada anúncio separado. A máscara que sai dentro dos kits não entra no consumo da máscara, então a máscara parece ter estoque sobrando enquanto, somando tudo, está acabando. E o kit, que ninguém compra, ganha alerta de compra próprio.
4. **Kit enviado ao Full não baixa os componentes.** Hoje ele é tratado como um produto à parte.
5. **Custo e imposto com dados de fornecedores diferentes.** Um kit pode ter componentes de dois fornecedores, com IPI, ICMS e ST diferentes. Um custo único digitado no kit (como é hoje) não representa isso.
6. **Transição sem estragar a produção.** Já existem inventários aprovados em produção. Os saldos que hoje estão nos kits precisam passar para os componentes sem mudar o total físico.
7. **Separar por anúncio.** Cada anúncio (catálogo, kit A, kit B) tem a própria cota de estoque no Mercado Livre. É preciso enxergar essa divisão e saber quando a soma das cotas passa do que existe no galpão.

---

## 2. Os dois tipos de kit (não confundir)

| | Kit do ML | Kit próprio (esta feature) |
|---|---|---|
| O que é | Anúncio com tag `bundle`, sem SKU | Anúncio normal, com SKU novo, montado por vocês |
| Como a Maipo identifica | `isKitItem(item)` = tag `bundle` e sem SKU (`src/lib/mercadolibre/listings/item-sku.ts:63`) | Hoje não identifica: vira produto comum |
| Receita (composição) | Cadastrada em Produtos → Kits (`Kit` + `KitItem`) | Não existe |
| Estoque na Maipo | Não vira `StockItem`. A venda baixa os componentes. | Vira `StockItem` com saldo próprio |
| Custo e imposto | Soma dos componentes (`resolveKitPricing`) | Custo digitado no cadastro do kit |
| Compras e Kanban | Fora (filtro `isKitItem`) | Linha e card próprios, com alerta de compra |

---

## 3. Pesquisa: como o código funciona hoje

### Estoque (`src/lib/stock/`, ver `src/lib/stock/README.md`)

- **Item de estoque = `user_product_id` (UP) do ML.** Há um `StockItem` por UP, e cada `Listing` aponta para o seu (`Listing.stockItemId`, `prisma/schema.prisma` ~201). O kit próprio tem UP próprio e por isso vira item.
- **Livro imutável:** `StockMovement`, com a chave de idempotência `(organizationId, sourceType, sourceId, sourceLineKey, stockItemId, type)`. O saldo do galpão fica materializado em `StockBalance.ownQty`.
- **Números:**
  - Total no galpão (`own`, vem do livro);
  - Depósito Flex/Agência (lido do ML);
  - Não separado = Total no galpão − Depósito;
  - Full (lido do ML).
- **Kit do ML na venda:**
  - `loadListingTargetIndex` (`src/lib/stock/stock-items.ts:182-238`) transforma cada `Kit` em `{kind:"kit", components:[{stockItemId, quantity}]}`.
  - Esse destino **sobrescreve** o destino de item do mesmo MLB (~`:227`). Também mapeia pelo UP do kit.
  - Se faltar `StockItem` para algum componente, o kit fica sem destino e a venda vira pendência (`unmapped_sale`).
- **Venda:** `planOrderStockEffects` (`src/lib/stock/sync/stock-order-effects.ts:213-224`) grava uma movimentação por componente.
  - `units = round(units × qtd)`;
  - `sourceLineKey = "${MLB}#${stockItemId}"`;
  - o local (own/full) vem do `node_id` da linha do pedido.
- **A conta do Full** (`sync/stock-full-account.ts`, `sync/stock-full-inbound.ts`):
  - uma subida do Full que as vendas não explicam vira `full_inbound` (−qtd no galpão);
  - vendas de kit (`#` no `sourceLineKey`) são ignoradas na conta do componente (`stock-full-account.ts:30-32`, `stock-full-inbound.ts:51`);
  - um kit próprio com `StockItem` teria a conta do Full rodando no item do kit, não nos componentes.
- **Não existe movimentação que transfira quantidade de um item para outro.** O enum `StockMovementType` está em `schema.prisma` ~1358. Montagem e conversão precisam de tipo novo.
- **Entrada de mercadoria:**
  - rota `POST /api/stock/entries` (`src/app/api/stock/entries/route.ts:42`);
  - lib `createStockEntry` (`src/lib/stock/ledger/stock-actions.ts:113`);
  - cria um `StockEntry` e um `StockLot` por linha, com os campos fiscais `unitCostNf`, `purchaseIcmsPercent`, `hasIcmsSt`, `purchaseCostWithSt`, `ipiPercent` e `extraCosts`;
  - sem custo no pedido, usa `currentCostForStockItem` (`:64`);
  - a movimentação usa `sourceType entry`, `sourceId entry.id` e `sourceLineKey lot.id`;
  - também fecha os ciclos de compra (`completePurchaseCyclesOnStockEntry`, `replenishment-cycle-data.ts:815`).
- **Ponte com os módulos por anúncio** (`src/lib/stock/stock-bridge.ts`):
  - `automaticWarehouseQtyByListing` (`:41`) dá o galpão só ao anúncio principal do item: Full → `ownQty`; fora do Full → `max(0, ownQty − depositQty)`.
  - Quem usa: Compras, Kanban, detalhe do item, fechamento mensal, `fetchOperationalListingIds` e `api/products/[mlItemId]`.
- **Inventário** (`src/lib/stock/counts/`): congela cada produto na hora da contagem. O ajuste é contado − esperado.

### Alertas de compra

- **Tabela de Compras:** `loadDashboardPurchaseData` (`src/lib/compras/analysis/dashboard-purchase-data.ts:205`).
  - Uma linha por produto físico, no anúncio principal das opções de venda (`foldSaleOptions`, `src/lib/compras/sale-options-fold.ts:61`, agrupado por UP).
  - Kits do ML ficam fora (`:254`).
- **Kanban Compras e Operações Full:** `src/lib/compras/board/replenishment-cycle-data.ts`.
  - Carregadores: `loadOperationsBoards` `:1057`, `loadOperationsBoardsFast` `:1196`, `streamOperationsBoardResync` `:1344`.
  - Kits do ML ficam fora em `:1102`, `:1262` e `:1375`.
  - `buildItemPlanningContext` (`:214`) monta dois planos: **compra** (estoque = ML + galpão) e **Full** (estoque = só ML).
  - Os ciclos (`ReplenishmentCycle`) são chaveados por `mlItemId`. As regras ficam em `src/lib/compras/board/replenishment-cycle.ts:165-223`.
- **Velocidade:** `fetchUnitsSoldForItemsInWindowCached` (`src/lib/mercadolibre/orders/sales-window-cache.ts:168`) lê pedidos por MLB, na janela de `salesAverageWindowDays`. As opções de venda são somadas por `foldSalesByKey` (`sale-options-fold.ts:114`).
- **Fórmula:**
  - `computePurchaseAnalysis` (`src/lib/compras/analysis/purchase-analysis.ts:178`);
  - `computeSuggestedPurchaseQty` (`:148`);
  - `buildPurchasePlan` (`:304`);
  - exibição em `computeStockPlanningDisplay` (`stock-planning.ts:61`).
- Ações do dia (`src/lib/rotina`) **não tem** regra de estoque. A home só conta ciclos abertos.

### Custo e imposto de kit

- `loadKitsByMlItemId` + `resolveKitPricing` (`src/lib/products/kit-data.ts:20` e `:58`):
  - custo = Σ(custo do componente × qtd), e o custo de cada componente já inclui IPI, ICMS e ST do cadastro dele;
  - alíquota = média ponderada pelo custo;
  - componentes sem cadastro vão para `missingSkus`.
- Esse caminho só é usado quando o anúncio **não tem SKU e é bundle** (`!sku && isKitItem(item)`):
  - Lucratividade: `src/lib/lucratividade/evaluation/financial-evaluation-data.ts:437` (load `:1061`);
  - DRE: `src/lib/dre/dre-month-data.ts:394` (load `:189-192`).
  - O kit próprio usa o custo do próprio `Product`.

### Cadastro de kit (UI e API)

- A UI é `src/components/products/KitsModal.tsx`, aberta por `ProductsClient.tsx`.
- `GET /api/kits/candidates` filtra com `isKitItem`. É a **única** trava que limita o cadastro a anúncios bundle.
- `POST /api/kits` (`src/app/api/kits/route.ts:56`) aceita qualquer `mlItemId`.
  - **Não confere se o anúncio nem os componentes são da organização.** Só existe a FK para `Product.mlItemId`. É um ponto de segurança (IDOR) a corrigir na feature.
- Consequência: uma linha `Kit` num kit próprio já faria a venda baixar os componentes. Mas custo, Compras e a conta do Full continuariam tratando o kit como produto à parte.

### Como os ERPs de mercado costumam resolver

Bling, Tiny/Olist e parecidos separam dois tipos de kit:

- **Kit virtual (composição):** não tem estoque. A venda baixa os componentes, e o disponível do kit é o mínimo entre componente ÷ qtd.
- **Kit montado (produção):** uma ordem de montagem consome os componentes e cria o estoque do kit pronto.

A proposta da Maipo é um misto dos dois: virtual no galpão, montado no Full.

---

## 4. Decisões tomadas com o usuário (15/12/2026)

- Os kits são montados **só** ao ir para o Full ou na saída de uma venda Flex/Agência. Não existe kit pré-montado na prateleira.
- O segundo item do kit é **produto controlado** (comprado e contado).
- **Transição:** o saldo atual de cada kit volta para os componentes, com prévia. Exemplo: kit A −150, máscara +150, item X +150. O total físico não muda.
- Galpão conta só componente. Kit próprio = receita. Alerta de compra no componente.
- Custo e imposto do kit próprio vêm dos componentes, cada um com os seus dados fiscais. Não existe lote do kit.

---

## 5. Regras propostas

| Situação | O que acontece |
|---|---|
| Cadastrar a receita num kit com saldo | Prévia, depois conversão (tipo novo `kit_conversion`): kit −N, cada componente +N×qtd, com lote ao custo de `currentCostForStockItem` |
| Entrada de mercadoria | Só no componente. A entrada no kit próprio é recusada, com explicação. |
| Venda Flex/Agência do kit | Baixa os componentes do galpão (já é assim para o destino `kit`) |
| Kit chegou no Full (subida na conta do Full do kit) | **Montagem** (tipo novo `kit_assembly`): componentes −qtd×N no galpão, consumindo os lotes deles. Sem lote no kit. |
| Venda Full do kit | Movimentação Full no item do kit, só para a conta do Full. Sem lote, sem componentes. |
| Inventário | Conta só componentes. O kit próprio sai da folha. |
| Galpão do kit próprio | Sempre 0. O `StockItem` do kit fica só para o Full (posição e conta). |
| Não separado do componente | Total no galpão − depósito próprio − Σ(depósito do kit × qtd) |
| Cotas por anúncio | Continuam no ML. A Maipo mostra a divisão e avisa quando a soma passa do galpão. |

**Custo e impostos:**
- O kit próprio usa `resolveKitPricing`. Nada de percentual único "achatado".
- O custo digitado no cadastro do kit deixa de valer, e a tela mostra "custo vem da receita".
- Componente sem custo cadastrado: o kit aparece como "custo incompleto", e a tela lista o que falta.
- O alerta de compra de cada componente aponta para o fornecedor dele (`getSkuSupplier`).

**Alertas de compra:**
- **No componente:**
  - velocidade = vendas próprias + Σ(vendas do kit × qtd), Flex e Full;
  - estoque = Total no galpão + Full próprio + Σ(Full do kit × qtd).
- A linha mostra de onde vem o consumo: "direto 3/dia · kit A 2/dia".
- O kit próprio sai do plano de compra. Os ciclos de compra abertos nele são fechados quando a receita é cadastrada.
- O kit próprio continua no plano do Full, com "dá para montar N". Se o item X for o gargalo, o alerta aponta o item X e cita os kits afetados.
- A fórmula de `purchase-analysis.ts` não muda. Muda só a entrada.

---

## 6. Plano em fases (cada uma pode ir para produção sozinha)

**Fase 1: receita, transição e entrada**
- `prisma/schema.prisma`:
  - `Kit.kind` (`ml_bundle` | `own`, padrão `ml_bundle`);
  - `kit_conversion` no `StockMovementType`.
  - As duas são aditivas (expand).
- `api/kits/candidates` + `KitsModal`: aba "Kit próprio", com os anúncios que têm SKU.
- `api/kits/route.ts`: conferir que o MLB e os componentes são da organização, e testar o caso negado.
- Nova caixa `src/lib/stock/kits/`, `kit-conversion.ts`:
  - plano puro, prévia e aplicação numa transação com `lockOrganizationLedger`;
  - bloqueia se houver inventário em andamento com o kit.
- `createStockEntry`: recusa kit próprio.
- `stock-bridge.ts`: galpão 0 no kit próprio.
- `counts/stock-counts.ts`: tira o kit próprio da folha.
- `stock-position.ts`: Não separado com as cotas dos kits.

**Fase 2: Full e custo**
- `kit_assembly` + `src/lib/stock/kits/kit-assembly.ts` (puro).
- `stock-full-inbound.ts` / `stock-full-account.ts`: uma subida no kit próprio vira montagem. O "Desfazer" do extrato também desfaz a montagem.
- `stock-order-effects.ts`: venda Full de kit próprio → item do kit, sem lote.
- `loadListingTargetIndex`: o destino `kit` leva o `stockItemId` do kit próprio.
- Lucratividade, DRE, Calculadora e Tributário: a condição vira "tem receita", no lugar de `!sku && isKitItem`.
  - Teste com dois componentes de IPI e ST diferentes.
  - Prévia antes de recalcular meses do DRE já reconciliados.

**Fase 3: alertas de compra**
- `sale-options-fold.ts`: somar no componente as vendas e o Full dos kits próprios (×qtd).
- `dashboard-purchase-data.ts` / `replenishment-cycle-data.ts`:
  - kit próprio fora do plano de compra;
  - kit próprio dentro do plano do Full, com "dá para montar N".

**Fase 4: cotas por anúncio e textos**
- Divisão por anúncio na gaveta do produto do Estoque + aviso de soma > galpão.
- `stock-labels.ts`, `StockGuide.tsx`, `src/lib/stock/README.md`. Perguntar sobre um tutorial guiado.

---

## 7. Perguntas em aberto

- **Kit com componente com ST e sem ST:** a média de imposto ponderada pelo custo reflete como o contador fatura o kit (nota com os itens separados ou nota do kit)? Confirmar com o contador.
- **Mudança de custo do kit no DRE:** confirmar com o usuário como tratar os meses já reconciliados.
- **Devolução de kit vendido por Flex:** volta como componentes ao galpão? (Provável que sim, pela regra da pendência "devolução a conferir".)
- **Kit que volta do Full** ("Voltou do Full"): desmontar, ou seja, os componentes voltam ao galpão?
- **Desfazer a receita depois de cadastrada:** o que acontece com o kit? Provavelmente volta a ser um produto comum, com saldo 0.

---

## 8. Verificação

- Testes `node:test` dos planos puros:
  - conversão;
  - montagem;
  - Não separado com cotas;
  - dobra de vendas e Full no componente;
  - custo com IPI e ST diferentes;
  - casos negados: entrada em kit próprio e receita com MLB de outra organização.
- `npm run test:dom` para o `KitsModal`.
- Banco local, roteiro de ponta a ponta:
  1. Inventário aprovado, kit A com 150.
  2. Cadastrar a receita e conferir a prévia.
  3. Entrada de 500 máscaras.
  4. Venda Flex do kit.
  5. Subida no Full do kit, depois venda Full.
  6. Conferir Posição, extrato, lotes, Compras e Lucratividade em cada passo.
- `npm run lint && npx tsc --noEmit && npm run test`.
- Migrations via `prisma migrate dev --create-only`, com revisão do SQL. Produção roda no deploy.
