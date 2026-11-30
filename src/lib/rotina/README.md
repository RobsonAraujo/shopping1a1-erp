# Ações do dia (módulo `rotina`)

> Regras protegidas deste módulo: PRE-03 a PRE-08 e PRE-10 em [`docs/CORE_BUSINESS_RULES.md`](../../../docs/CORE_BUSINESS_RULES.md), a fonte oficial da fórmula. Mudança que altera resultado segue o protocolo de [`.claude/rules/nucleo-financeiro.md`](../../../.claude/rules/nucleo-financeiro.md).

Na tela e no menu o nome é **Ações do dia**, e a página é `/dashboard/acoes`. Os nomes antigos redirecionam para ela: `/dashboard/rotina` ("Rotina") e `/dashboard/central-anuncios` ("Central de anúncios", nome que ainda aparece nos comentários do código como "a Central"). As APIs (`/api/rotina/*`) e o código mantêm o nome interno `rotina`.

Página `/dashboard/acoes`: a lista de trabalho diária de quem cuida dos **anúncios próprios** e do **catálogo**. Não é relatório. Cada linha é uma tarefa ("colocar promoção", "brigar no catálogo") com o **preço mínimo** que mantém a margem que o usuário definiu.

## Estrutura

```
src/lib/rotina/
  rule-registry.ts      # regras: chave, tipo, segmento, rótulos. Só metadado (client-safe)
  settings-shared.ts    # tipo + defaults + limites das metas (client-safe)
  rules.ts              # predicados das regras e meta efetiva. Puro
  floor-view.ts         # piso que vale (margem × PMA), desconto máx., faixas, veredito de catálogo. Puro
  catalog-raise.ts      # "Subir preço no catálogo": teto estimado pelo concorrente mais barato. Puro
  catalog-history.ts    # "perdendo desde" e "você subiu de X para Y", pelos snapshots. Puro
  visibility.ts         # feito / adiado / ignorado / continua. Puro
  reconcile.ts          # memória das ações a cada rodada (abre, reabre, resolve). Puro
  links.ts              # catálogo → próprio, e vínculo novo. Puro
  view.ts               # monta a página inteira (frases, ordem, listas de apoio). Puro
  view-summary.ts       # contadores e grupos, já com decisões otimistas (client-safe)
  floors.ts             # os dois mínimos com cotação real do ML (I/O)
  refresh.ts            # o "Atualizar": rodada em lotes, trava, retomada (I/O)
  rotina-view-data.ts   # leitura da página — só banco (I/O)
  rotina-settings.ts / listing-targets.ts / action-state-data.ts / health-row.ts
src/lib/pricing/min-price-segments.ts   # mínimo ciente das faixas de frete (puro, cotação injetada)
```

UI: `src/app/dashboard/central-anuncios/` + `src/components/rotina/`. Rotas: `/api/rotina/{refresh,actions,settings,targets/[mlItemId],simulate,simulate/floor}`. Calculadora: `src/app/dashboard/calculadora/` + `src/components/calculadora/` (ver abaixo).

## Duas fontes de dado

| Fonte | O que traz | Frescor |
|---|---|---|
| **Rodada** (`ListingHealth`, botão Atualizar) | margem MC e após ADS, os dois mínimos, ADS/TACOS, promoção, vendas/dia, tags e vínculos | quando o usuário clica (sem cron na v1) |
| **Catálogo ao vivo** (`Listing.catalog*`, cron de catálogo) | perdendo / dividindo / ganhando, preço p/ ganhar; enquanto ganha, as ofertas dos concorrentes (`catalogCompetitors`) | ~1h por seller |

A página **só lê o banco**: abrir não chama o ML. As regras são avaliadas **na leitura**, então mudar uma meta vale na hora. O que muda com a meta e exige ML é só o preço mínimo: ele aparece como "calculado com outra meta" até recalcular.

## Regras

| Chave | Seg. | Tipo | Dispara quando |
|---|---|---|---|
| `catalog_losing` | Cat. | condição | `catalogStatus = losing` |
| `no_recent_sales` | Ambos | exibição | ativo, idade ≥ N dias e **nenhuma venda** nos últimos N dias (padrão 3; chips na lista, só até os dias de vendas lidos — `resolveNoRecentSalesDays` derruba um prazo salvo maior). Usa `lastSaleAt` / `salesWindowDays` do Atualizar, que lê `rotinaSalesWindowDays` (Metas, padrão 14; solto da Janela de vendas de Planejamento). O grupo só some quando nem o menor prazo tem anúncio aberto. Feito/Adiar/Ignorar abrem estado (a rodada não reconcilia); Feito volta "continua" no próximo Atualizar, e venda depois da decisão abre episódio novo |
| `promo_expiring` | Próp. | condição | o anúncio fica **sem promoção** em ≤ `promotionExpiringSoonDays`: a ativa mais as programadas (`pending`) que emendam nela, começando até o dia seguinte (ver abaixo) |
| `catalog_takeover` | Próp. | evento | catálogo **novo** ligado a um próprio |
| `margin_below_min` | Ambos | condição | margem **após ADS** < mínimo (MC se o ADS não serve) |
| `below_pma` | Ambos | condição | preço < PMA |
| `tacos_above` | Próp. | condição | ADS ativo e TACOS 7d > meta, ou gasto sem venda (sempre os 7 dias da rodada; o de hoje só no Simular) |
| `catalog_shared` | Cat. | condição | `catalogStatus = shared` |
| `catalog_raise_price` | Cat. | condição | `catalogStatus = winning`, concorrentes lidos há ≤ 3h e teto estimado ≥ preço de hoje + alta mínima (ou nenhum outro vendedor no produto) |
| `ads_missing` | Próp. | condição | `adsStatus` ≠ `active` (usa `adsStatus`, não `hasActiveAds`, que conta pausado como ativo) |
| `promo_missing` | Próp. | condição | consulta de preço OK e sem desconto |

Promoção programada: a rodada guarda em `promotion_windows` as promoções `started` e `pending` da mesma consulta `/seller-promotions/items/{id}` que já lia a data de término, sem chamada nova. `promotionCoverage` (`src/lib/mercadolibre/promotion-coverage.ts`) emenda as programadas que começam até o dia seguinte ao fim da cobertura (dia civil de SP). Se houver buraco, a tarefa fica e o card diz quantos dias sem promoção. A Home (widget Promoções, lista "vencendo") usa a mesma função. `promo_missing` não olha programadas: anúncio sem promoção hoje é tarefa.

Invariante herdado da Home: **consulta que falha não vira problema**.
- Falha de preço → `promotionKnown=false` → não entra em "sem promoção". Antes, a Lucratividade engolia a falha com fallback; agora marca a linha.
- Product Ads fora do ar → nenhuma regra de ADS.

## Subir preço no catálogo (estimativa)

`price_to_win` não dá teto: quando o anúncio ganha, ele devolve o próprio preço e o próprio anúncio como vencedor. O teto sai de `GET /products/{catalog_product_id}/items`, lido pelo poll de catálogo **só para quem está ganhando** (+1 a 3 chamadas por catálogo ganhando por hora: 100 ofertas por página, até 300). O resumo (`summarizeCatalogCompetitors`) fica em `Listing.catalogCompetitors` e também no `rawResponse` do snapshot, para calibrar a folga depois. As ofertas do próprio vendedor não contam como concorrência, mas o "irmão" mais barato fica em `ownOther`.

- **Modelo**, tirado dos snapshots reais: preço igual ao do vencedor divide o 1º lugar; tomar a vitrine exigiu ~1–3% abaixo dele. Com C = concorrente mais barato:
  - **dividir** ≈ C;
  - **ganhar sozinho** ≈ C × (1 − folga). A folga padrão é 3% (`catalogRaiseCushionPercent`).
- **Conservador:** não dá crédito pelo seu Full contra quem não é Full. Concorrente perto do mais barato com entrega melhor que a sua vira aviso no card.
- **Faixa do frete:** se o teto cair numa faixa conhecida (`floorBands`), fica logo abaixo dela. As faixas só cobrem preços até o de hoje, então o card pede para simular antes de mudar.
- **Sempre dito como estimativa.** A caixa do card diz "É uma estimativa: simule antes e, depois de subir, confira…".
- **Depois do "feito":** a leitura de catálogo seguinte mostra o resultado em "Resolvidos hoje":
  - continua ganhando (verde);
  - passou a dividir (amarelo);
  - passou a perder (vermelho), com o preço para voltar.
  
  O card de perdendo/dividindo que reaparece diz "Você subiu de X para Y", quando a subida veio até 1 dia antes do status de agora.
- **Outro anúncio seu no mesmo produto** (`ownOther`): se ele está entre o preço de hoje e o teto, o card avisa que, passando dele, a vitrine tende a ir para ele, e pede para subir os dois.
- **Formato validado com resposta real** (`scripts/probe-catalog-competitors.ts`, só GETs, rodado em 2026-11-12):
  - `price` já é o preço de venda, com promoção (`original_price` é o de antes). `seller_id` é número, e a logística vem em `shipping.logistic_type`.
  - A lista **inclui as ofertas do próprio vendedor**, e a ordem é quase por preço, mas não estrita. Ordenamos aqui e lemos até 300 ofertas.
  - `/products/{id}` traz `buy_box_winner: null`, mesmo quando o anúncio ganha. Não serve.
  - `price_to_win` `version=v2` devolve o mesmo status e preço. Muda só `boosts`: em vez de um objeto de booleanos, vem uma lista com `boosted`/`opportunity`, e também os `boosts` do vencedor. O código segue no v1, porque nada lê `boosts` hoje.
  - **O ML pesa o que a lista não mostra.** Num produto, um Full a R$ 53,82 (loja oficial, entrega no mesmo dia) ganhava de ofertas a R$ 51,65 e R$ 53. Para outro Full no mesmo preço tomar a vitrine, o ML pedia R$ 47,09, ou seja, 12,5% abaixo. A folga de 3% vale para o caso comum; com concorrente mais forte, o card pode errar para cima, e por isso a tela pede para conferir depois.

## Preço mínimo

- Meta = margem mínima **após ADS** do anúncio (exceção em `ListingTarget`) ou do segmento.
- **Mínimo após ADS** = menor preço com MC ≥ meta + TACOS. É exato no modelo da Lucratividade (`computeMarginAfterAds` = MC − TACOS). O card mostra também o **mínimo MC**.
- **PMA é piso duro.** O PMA dentro de uma faixa proibida empurra o piso para o fim da faixa.
- **Faixas de frete**: a margem não é monotônica no limiar do frete grátis (~R$ 79): abaixo dele o frete não é do vendedor. `findMinSalePriceBySegments` divide a busca em segmentos de frete constante (o limiar sai das cotações) e devolve o menor preço válido + as faixas a evitar. A Lucratividade continua com a busca antiga (`refineMinSalePriceForTargetMargin`); trocar lá é decisão separada.
- **Veredito de catálogo**: o preço p/ ganhar é comparado com o piso. Se ele cair numa faixa proibida, o sugerido fica logo abaixo dela.

## Simulador de preço ("e se eu vender a R$ X?")

- Botão **Simular** em cada ação (menos o aviso de catálogo novo) e na aba Anúncios.
  - Nas ações de catálogo perdendo/dividindo, abre já testando o **preço p/ ganhar** (ou o sugerido logo abaixo da faixa do frete).
  - Nas outras ações, abre testando o mínimo (ou o preço de hoje).
- Mesma conta da Lucratividade e do preço mínimo (`computeFinancialMargin` + `computeMarginAfterAds`, em `simulate-margin.ts`). Simular o preço mínimo devolve a margem-alvo.
- Custo, imposto, rebate e ADS vêm de `ListingHealth.pricingInputs`, gravado na rodada. Taxa e frete são cotados no ML para cada preço: 1 + 2 chamadas por simulação.
  - Sem retrato (catálogo antes da primeira atualização), monta a linha da Lucratividade na hora: mais lento.
- Rota `POST /api/rotina/simulate` (`{ mlItemId, prices?[], listingTypeId? }`, até 5 preços). Sem `prices`, simula no preço de hoje (a resposta traz `salePrice`). Preço já simulado não consulta o ML de novo; os testados ficam em "Comparar".
- Atalhos (`buildSimulatorSuggestions`, `simulatorSetupForListing`) ficam em `simulator-suggestions.ts`, puro: a Central monta no navegador, a Calculadora no servidor.
- As chamadas passam por `SimulatorApi` (`simulator-api.ts`): o padrão são as rotas; a demonstração da landing injeta uma versão local.

### TACOS de hoje ou 7 dias

As **tarefas, os números do card e o Mínimo da rodada usam sempre o TACOS dos últimos 7 dias**, lido no Atualizar. Os grupos que dependem dele ("Ajustar margem" e "Revisar ADS", `TACOS_RULES` em `rule-registry.ts`) avisam isso, em cinza, quando abertos. Na aba Anúncios, a coluna diz "TACOS 7d".

O TACOS de hoje entra só no **Simular**, para calcular preço (`RotinaTacosSimulator`), com o seletor "TACOS de Hoje | 7 dias":
- **Base inicial**: "Ajustar margem" e "Revisar ADS" abrem em 7 dias, batendo com a tarefa e o Mínimo do card. As outras seções e a aba Anúncios abrem em Hoje, como a Calculadora. A escolha vale para aquele simulador.
- **7 dias**: o retrato do Atualizar, sem chamada a mais; vale o "Mínimo" da rodada.
- **Hoje**: lê o ADS de hoje uma vez (`POST /api/rotina/simulate/ads`, +1–2 chamadas).
  - Enquanto lê, a conta continua nos 7 dias, para o rótulo casar com o número.
  - Gasto de hoje sem venda: o TACOS não sai, a conta decide pela MC e o card oferece "Usar o TACOS de 7 dias".
- **Trocar não cota nada**. A resposta do simulador traz os insumos (`RotinaSimulation.inputs`). A prop `adsOverride` refaz os preços já cotados com `rescoreWithInputs` (`src/lib/pricing/tacos-basis.ts`), mantendo a taxa e o frete.
- **Mínimo no TACOS de hoje**: o da rodada (7 dias) some e entra "Calcular mínimo". A rota `floor` recebe `tacosBasis: "today"`, lê o ADS de hoje e faz a mesma busca (`contextWithAds` + `floorWithContext`).
- A Calculadora usa o mesmo seletor (`TacosBasisToggle`), a mesma conta e a mesma `adsOverride`.

### Clássico ↔ Premium

- Seletor **Tipo do anúncio** na calculadora, só para `gold_special`/`gold_pro`. O tipo de hoje vem do item ao vivo e leva o selo "atual".
- No outro tipo, **só a taxa muda**: `listing_prices` com o outro `listing_type_id` (`resolveMlCostsAtPrice(..., { listingTypeId })`, via `itemAsListingType`). Frete, custo, imposto, rebate da última venda, TACOS, meta e PMA continuam os de hoje.
  - O frete é cotado por `item_id`, então não muda de tipo. Só o fallback sem `item_id` manda o tipo simulado.
- Trocar o tipo refaz o preço do campo nesse tipo. Os resultados ficam por (preço, tipo), e "Comparar" etiqueta o tipo quando mistura os dois.
- **Mínimo no outro tipo**: `POST /api/rotina/simulate/floor` (`{ mlItemId, listingTypeId?, targetPercent? }`), uma vez por tipo (e margem).
  - É a mesma busca da rodada (`computeFloorsFromSeed`, MC e após ADS, ciente das faixas de frete), com a meta de agora.
  - Depois passa por `buildFloorView`, então o PMA segue piso duro.
  - Faz ~20–40 cotações, por isso fica separado da margem.
  - No outro tipo, o atalho "Mínimo" da rodada some e entra "Mínimo no Premium/Clássico".
- **Etiqueta Clássico/Premium** (`ListingTypeTag`, tom neutro) no card, na tabela Anúncios e na folha do simulador.
  - O tipo viaja em `pricing_inputs.listingTypeId` (JSON, sem coluna nova). Retrato anterior a esta versão não tem etiqueta até o próximo Atualizar.

## Calculadora (Financeiro)

Página `/dashboard/calculadora` (menu Financeiro, depois de Lucratividade): todos os anúncios à mão, para testar qualquer preço fora de uma tarefa. Usa o mesmo simulador da Central, mas **não depende do retrato da Central**: cada anúncio é lido agora no ML quando o usuário o abre. O código fica em `src/lib/calculadora/`.

- **Lista** (`calculator-listings-data.ts`): só banco, nenhuma chamada ao ML. É um diretório (título, SKU, imagem, segmento), ordenado por título.
  - Junta os `Listing` ativos com os anúncios que a Central já leu (`ListingHealth`, só os campos de exibição), porque o `Listing` é preenchido por fluxos avulsos e pode não ter todos.
  - Nenhum número sai do retrato.
- **Leitura ao vivo** (`live-read.ts`, rota `POST /api/calculadora/read`): roda ao abrir o anúncio (clique ou Enter; ↑/↓ na lista não lê).
  - É a mesma linha da Lucratividade em "Simulação · preço de hoje" (`loadFinancialEvaluationRowsForItems`): preço com promoção, taxa e frete cotados, rebate, custo do cadastro, imposto de 30 dias.
  - Acrescenta o `price_to_win` no catálogo e a meta (configuração da Central, não retrato).
  - A faixa **"Agora · lido às HH:MM · Ler de novo"** mostra preço, MC, após ADS, TACOS e imposto, cada um com a sua janela.
  - O imposto mostra "30 dias · até dd/mm" (`taxSource` no `onMeta` da linha) ou "alíquota do Simples".
- **TACOS: hoje ou 7 dias**. O padrão é o de **hoje** (`getProductAdsDateRange(1)`), lido junto com o anúncio.
  - "7 dias" (`POST /api/calculadora/ads`) é lido só quando o usuário escolhe. É a mesma janela da Lucratividade e da Central, contando hoje.
  - A escolha vale para os próximos anúncios da visita; cada visita começa em "Hoje".
  - Enquanto o de 7 dias não chega, a conta continua no de hoje, para o rótulo sempre casar com o número.
  - Gasto de hoje sem venda: o TACOS não sai, a conta decide pela MC e a faixa oferece "Usar o TACOS de 7 dias".
- **Trocar a base não cota nada**. Cada preço simulado traz a taxa e o frete cotados. O simulador refaz a conta no navegador com o outro TACOS (`adsOverride` + `rescoreWithInputs`, em `src/lib/pricing/tacos-basis.ts`, a mesma base do Simular da Central).
  - O mínimo calculado é guardado por base e por leitura (`floorScope`).
- **Simular** (`POST /api/calculadora/simulate`, `/floor`): o navegador devolve os insumos da leitura, então cada preço só cota taxa e frete (item + 2 chamadas).
  - O servidor confere que o anúncio é da loja e monta o contexto para `simulateWithContext` / `floorWithContext`, a mesma conta da Central.
  - Os insumos só calculam um número que volta para o mesmo usuário; nada é gravado.
  - O imposto aceita de −100% a 100%. Ele pode ser **negativo** e isso é legítimo: em Lucro Real, produto com ICMS-ST vendido para fora do estado tem crédito da compra + ST recuperável maiores que o débito (decisão do usuário, 2026-11-26). Antes a validação exigia ≥ 0 e Simular dava 400 nesses anúncios.
- **Mínimo**: não há mínimo pronto (`refreshFloor={false}`). Ele sai sempre no botão "Calcular mínimo" (~20–40 cotações), com o PMA e o desconto máximo de promoção.
- **Margem mínima que eu aceito**: abre na meta que vale (a própria ou a do segmento) e o usuário mexe à vontade, sem gravar nada. O veredito muda no navegador (`withTarget`), sem cotação.
- **Na compra** (`purchase-cost.ts`): cada preço simulado diz **até quanto dá para pagar** no produto para fechar a margem mínima, e o **custo do orçamento** troca o custo do cadastro na conta.
  - Não cota nada. Num preço já cotado, taxa e frete não dependem do custo; imposto (% da venda) e ADS (TACOS × preço) também não. A margem é linear no custo.
  - `maxProductCostAtPrice` faz uma bisseção no centavo com o próprio veredito do simulador (`simulateMarginAtPrice`). Pagar o limite fecha a meta, um centavo a mais não. "Empate (0%)" é a mesma conta com meta 0.
  - **Orçamento ≠ custo da conta.** O custo da conta é `(custo c/ ST ou custo NF) × (1 + IPI)` (`computeEffectivePricingCost`). O fornecedor cota o preço unitário na NF, então o "pague até" e o campo do orçamento ficam em **NF por unidade**, com o custo na conta ao lado.
    - A leitura traz a `purchaseBasis` (IPI, ST e unidades do produto do cadastro, com a mesma precedência do custo: `mlItemId`, depois SKU). Ela só vale se refizer o custo que a leitura usou; senão, tudo fica no custo da conta.
    - A ST de outro preço é estimada na proporção do cadastro (custo c/ ST ÷ custo NF).
    - Kit de um produto só × N: por unidade (÷ N). Kit de vários produtos: só o custo do kit, na conta.
  - O orçamento entra nas simulações e no "Calcular mínimo" (os insumos que o navegador manda já levam o custo do orçamento). No simulador, `costOverride` refaz os preços já cotados e `resultExtra` põe a linha "Na compra" em cada preço, inclusive no "Comparar".
  - A linha segue a base do TACOS da tela. Com "Hoje", sugere o de 7 dias, mais estável para uma compra.
  - O rebate da última venda em promoção entra no limite; a linha avisa que sem ele o limite cai.
  - Anúncio bloqueado (sem custo, sem alíquota, kit incompleto) segue sem simulador: o cadastro vem antes (decisão do usuário, 2026-11-19).
  - Aproximação: o imposto é a média efetiva de 30 dias do Tributário. Num regime com crédito na compra, comprar mais barato pode subir um pouco o imposto, e a conta não pega isso.
  - A Central não usa (não passa `costOverride` nem `resultExtra`).
- **Custo no ML**:
  - abrir um anúncio custa ~6–7 chamadas e 1–3 s (+1 no catálogo);
  - "7 dias" custa +1–2;
  - cada preço custa 3.
  - As últimas 5 calculadoras ficam montadas com `<Activity>`: voltar a uma delas não lê nem cota de novo.
- **Busca** (`calculator-search.ts`): por palavras em qualquer ordem, sem acento, MLB de qualquer jeito (`MLB123`, `mlb-123`, `123`), SKU/MLB exato no topo. ↑/↓ e Enter na lista; `/` volta à busca.
- **URL**: `?anuncio=MLB…` guarda o anúncio aberto, via `pushState`/`replaceState` (sem refazer o servidor).
  - Entrar na calculadora empilha (o voltar do celular volta à lista); trocar de anúncio substitui.
  - Os recentes ficam no `localStorage` do navegador.
  - O detalhe do anúncio na Lucratividade tem "Abrir na Calculadora".
- **Landing** (`#calculadora`): `DemoCalculator` usa a mesma tela no modo `demo` com `createDemoCalculatorApi` (`calculator-demo.ts`). Tudo roda no navegador:
  - a leitura é local, com TACOS de hoje e de 7 dias de exemplo;
  - a conta de margem é a mesma (`simulateMarginAtPrice`);
  - a taxa e o frete saem de uma tabela simples (12%/17%, custo fixo abaixo de R$ 79, frete grátis a partir de R$ 79).
  - A página `/margem-de-contribuicao-mercado-livre` segue com a calculadora de números digitados (`MarginCalculator`).

## Rodada (`refresh.ts`)

- Trava por organização: `pg_advisory_xact_lock` + run `running` com `heartbeatAt`. Run sem batimento há 2 min é considerada morta.
- Lotes de 20, cada um gravado em transação própria (retrato + reconciliação + eventos).
- Orçamento de 240 s (`ROTINA_REFRESH_BUDGET_MS` sobrescreve em teste). Passou dele, fica `partial` e o client chama de novo.
- **Baseline**: a primeira rodada completa não gera `catalog_takeover`; os vínculos existentes vão para "Próprios que já têm catálogo ligado". Catálogo criado há mais de 30 dias também não vira evento.
- **Só anúncios ativos** (`fetchAllUserItemIds` com `status: active`): toda regra descarta pausado e encerrado, e calcular pausado era ~metade da rodada sem gerar tarefa. A aba "Todos os anúncios" lista só ativos; pausado que volta entra na rodada seguinte.
- Só sai do retrato o que o ML confirmou que não está mais ativo. Falha de leitura **não** apaga.
- Custo: 3–5 chamadas por anúncio para preço/taxa/frete/rebate (a mesma linha da Lucratividade), mais ~20–40 cotações por anúncio para os mínimos (só frete na busca do limiar). Log `[rotina-refresh]` com tempo por etapa.

## Pendente de validação com dados reais

1. **Vínculo catálogo → próprio**: a ordem é `item_relations` → `catalog_product_id` → SKU único. Conferir num caso real ("o ML criou o catálogo do meu MLB X") quais campos o `/items/bulk` traz.
2. **`adsStatus` nulo** ("Fora do Product Ads"): confirmar se é "não elegível" ou "nunca anunciado".
3. **Faixa do frete**: a cotação de frete repassa o `free_shipping` do item. Se o ML cotar o frete abaixo de R$ 79 para item com frete grátis marcado, não haverá faixa (o que também é o comportamento real do anúncio).
4. Links do painel do vendedor (promoções/ADS): hoje "Abrir no ML" usa o permalink do anúncio.

## Deploy

`prisma migrate deploy` **antes** do código: `loadOperationalSettings` lê todas as colunas de `operational_settings`. Migrations da Central:
- `20261110120000_rotina`: tabelas e colunas `rotina_*`
- `20261110150000_rotina_pricing_inputs`: `listing_health.pricing_inputs`, usado pelo simulador
- `20261112120000_listing_health_promotion_windows`: `listing_health.promotion_windows`
- `20261112150000_catalog_raise_price`: `listings.catalog_product_id`, `listings.catalog_competitors(_at)` e `operational_settings.rotina_catalog_raise_*`
