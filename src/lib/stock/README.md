# Estoque automático

> Regras protegidas deste módulo: LUC-06 em [`docs/CORE_BUSINESS_RULES.md`](../../../docs/CORE_BUSINESS_RULES.md), a fonte oficial da fórmula. Mudança que altera resultado segue o protocolo de [`.claude/rules/nucleo-financeiro.md`](../../../.claude/rules/nucleo-financeiro.md).

Livro de estoque por produto físico. Vendas de todos os canais baixam sozinhas. O usuário registra as entradas de mercadoria e os envios ao Full: escolhe os produtos e a quantidade, e o Full sobe sozinho no ML quando a mercadoria chega. O custo por lote (PEPS) troca sozinho quando o lote antigo acaba, e o inventário mensal confere e corrige.

Telas: `/dashboard/inventory` (Posição), `/entradas`, `/movimentacoes`, `/inventario`, `/historico` (fechamento mensal, que já existia).

O ícone ao lado do título "Estoque" abre o guia "Como funciona o estoque" (`StockGuide.tsx`), com as regras para quem usa. Ao mudar uma regra aqui, atualize o guia também.

## Os números de um produto

| Número (no código)                    | O que é                                                                                            | De onde vem                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Total no galpão** (`own`)           | tudo que está fisicamente com o vendedor: Depósito Flex/Agência + não separado                     | o livro: soma das `StockMovement` com `location = own` (`StockBalance`) |
| **Depósito Flex/Agência** (`deposit`) | o "estoque no depósito" do ML, ou seja, o que está separado para vender por Flex, Agência e Coleta | ML: `seller_warehouse` em `GET /user-products/{UP}/stock`               |
| **Não separado** (`unseparated`)      | o que ainda não foi separado para o depósito                                                       | conta: Total no galpão − Depósito Flex/Agência. Ninguém lança.          |
| **Full**                              | tudo que está com o ML, menos o perdido                                                            | ML: `GET /inventories/{id}/stock/fulfillment`                           |
| **Total**                             | Total no galpão + Full                                                                             | conta                                                                   |

- Os nomes e as explicações que as telas mostram ficam em `stock-labels.ts` (uma fonte só para Posição, gaveta, guia, extrato e inventário).
- Antes de dez/2026 a tela chamava o Total no galpão de "Em casa", o Não separado de "Galpão" e o depósito de "Depósito".

- Leitura do ML que falhou vira `null`, e a tela mostra "—", nunca 0 (`stock-position.ts`).
- **Full fora da venda:** a tela nomeia cada parte pelo status do ML (`not_available_detail`, guardado em `StockItemMlPosition.fullUnavailableDetail`): em transferência (`transfer`), retirada (`withdrawal`), sem cobertura fiscal (`noFiscalCoverage`), processo interno… O perdido (`lost`) aparece à parte e fica fora do total.
  - Só `transfer` é "em transferência". Antes a tela chamava tudo que estava fora da venda de "em transferência" (um anúncio mostrou 44 quando o ML tinha 19).
- Separar mercadoria para venda continua sendo feito no ML: o Não separado cai sozinho.

## Identidade: item de estoque = `user_product_id`

- As "opções de venda" (Clássico, Premium, B2B…) são MLBs diferentes com o mesmo UP e o mesmo estoque no ML.
- `StockItem` é 1 por UP, e cada `Listing` aponta para o seu (`stockItemId`). Nunca por SKU: o SKU é editável e repetível.
- MLB desconhecido numa venda: a sincronização busca o anúncio e o liga pelo UP (`stock-items.ts`).
- Kit (tag `bundle`) não vira item: a venda baixa os componentes (`KitItem`).
- **O principal do item é o mesmo das opções de venda no resto do ERP** (`src/lib/products/listing-groups.ts`): o anúncio cadastrado em Meus Produtos; sem cadastro, o que o item já tinha. `alignStockPrimaries` corrige `primaryMlItemId` quando o cadastro entra numa opção que não era o principal.
- **Item de estoque existe também sem o Estoque ativado.** A rodada de vínculo das opções de venda (`maybeLinkListingGroups`, no segundo plano, no máximo a cada 6 h por seller) cria `Listing` + `StockItem` para toda organização, sem saldo, lote ou movimentação. A ativação reaproveita esses itens.

## Sincronização (`stock-sync.ts`) — sem cron

Não existe cron de estoque. A sincronização roda em três situações (antes de tudo, em segundo plano, a rodada de vínculo das opções de venda, com ou sem ativação — ver "Identidade"):

- **Quando alguém usa o ERP:** o `StockBackgroundSync`, montado no layout do dashboard, entra em segundo plano. Ele não recebe nada do servidor e só começa com a página já pronta. Roda no máximo 1 vez a cada 10 min por aba, e o servidor responde `skipped: "fresh"` na hora, sem chamar o ML, se outra aba ou pessoa já leu.
  - Fora do Estoque, faz só o leve: vendas novas + depósito/Full de até 30 produtos que venderam.
  - Na Posição do Estoque, relê depósito e Full de tudo, no máximo a cada 2 h.
- **Nos botões da tela:** "Sincronizar agora" e "Reler tudo no ML".
- **Antes do fechamento mensal**, que já tem cron: `syncStockBeforeSnapshot` em `inventory-month-snapshot.ts`.

Passos de cada rodada:

1. **Vendas** (`stock-orders-sync.ts`):
   - Lê os pedidos alterados desde o cursor (`order.date_last_updated`, com 10 min de sobreposição) em **fatias de 6 h**, da mais antiga para a mais nova.
   - Cada fatia grava e avança o cursor. Em segundo plano, passou de 45 s, para, e a próxima rodada continua, sem perder nem repetir nada.
   - Aplica `planOrderStockEffects` (`stock-order-effects.ts`, puro).
   - O local de cada linha vem de `order_items[].stock.node_id`: um nó do vendedor (`BRP…`, guardado em `StockSyncState.sellerNodeIds`) é saída de casa; um centro do ML é Full.
   - O envio só é lido quando falta o nó, num cancelamento, ou para mostrar o canal de uma venda de casa.
2. **Leitura do ML** (`stock-positions.ts`): lê e grava depósito e Full. Na mesma rodada, a conta do Full transforma em "Entrou no Full" a subida do Full que as vendas não explicam (ver "Entrada no Full").
   - Na releitura completa, liga também os anúncios novos (ativos ou pausados) que ainda não viraram item (`linkNewSellerListings`). Assim o produto aparece no Estoque, e dá para registrar a entrada dele, antes da primeira venda.

Cada evento vira o seguinte:

| Evento                                                                      | Total no galpão                  | Lote                                  |
| --------------------------------------------------------------------------- | -------------------------------- | ------------------------------------- |
| Venda paga, saiu de casa                                                    | −qtd                             | consome                               |
| Venda paga, saiu do Full                                                    | — (o ML cuida)                   | consome                               |
| Cancelada antes do envio                                                    | estorna                          | devolve ao lote de origem (se aberto) |
| Cancelada depois do envio ou devolvida                                      | pendência "devolução a conferir" | conforme a decisão                    |
| **Entrou no Full** (`full_inbound`, automático pela conta do Full)          | −qtd                             | — (só muda de lugar)                  |
| Desfazer uma entrada no Full (`full_inbound` com +qtd, origem `manual`)     | +qtd                             | —                                     |
| **Voltou do Full** (`full_return`, na gaveta do produto)                    | +qtd                             | —                                     |
| Envio ao Full registrado à mão (`full_transfer`, só histórico até nov/2026) | −qtd                             | —                                     |
| Registrar saída: perda, avaria, brinde… (`manual_out`)                      | −qtd                             | consome                               |
| Entrada de mercadoria                                                       | +qtd                             | cria lote                             |
| Ajuste, inventário                                                          | ±qtd                             | consome ou devolve                    |

- Tudo idempotente pela chave única de `StockMovement`. O saldo é recalculado (não incrementado) a cada escrita, com o livro travado (`pg_advisory_xact_lock`) só durante as gravações: as chamadas ao ML ficam fora das transações.
- Durante a viagem até o Full (despachado, o ML ainda não recebeu), a mercadoria continua no Total no galpão: o Total fica certo, e o galpão físico tem menos até o ML receber. No inventário, ela vai em "A caminho do Full".

## Entrada no Full (automática): a conta do Full

O ML não avisa "chegou o envio X". Conferido na conta real em dez/2026 (`scripts/probe-full-inbound-signal.ts`):

- `GET /stock/fulfillment/operations/search` exige `inventory_id`: não dá para buscar as operações do vendedor de uma vez.
- Nenhuma operação cita os envios do vendedor (3 envios de out/2026, de 240, 240 e 300 un). A mercadoria entra como centenas de `TRANSFER_DELIVERY` (873 em 59 dias, em 2 produtos), misturadas com as transferências internas do ML.
- As réplicas da API do Full divergem por segundos (174 × 183 no mesmo minuto, nov/2026).
- Os agendamentos de envio ao Full não estão na API, e mudam (chega menos, atrasa, é cancelado): não servem de verdade.

Por isso a fonte é o total do Full que o ML mostra (`stock-full-account.ts`, puro; `stock-full-inbound.ts`, banco e ML):

- **A conta, por item, a cada leitura:** subida sem explicação = (Full agora − Full da última conta) − (o que as movimentações explicam: venda Full −, estorno +, "Voltou do Full" −, envio registrado à mão +). Venda de kit não conta para o componente: quem sai do Full é o anúncio do kit.
- **Subida:** lê o Full mais duas vezes e fica com a do meio (`confirmFullRead`). Confirmada, vira `full_inbound` (−qtd no galpão, origem `ml_fulfillment`, nota "O Full foi de X para Y…"), sem efeito no lote.
- **Queda sem explicação** nunca baixa o galpão: vira déficit (`StockItemMlPosition.fullDeficitQty`), que absorve as próximas subidas. Cobre a venda que a sincronização leu com atraso e a retirada registrada depois.
- **Gravação:** uma transação só, com o livro travado, no fim da leitura (`accountFullArrivals`). Subida sem confirmação espera a próxima leitura. A primeira leitura de cada item só guarda a base: nada anterior vira entrada.
- **Inventário aprovado** zera o déficit dos produtos contados: o galpão contado vira a verdade.
- **Sem cron:** roda nas leituras que já acontecem (em segundo plano, a cada 10 min, para os produtos que venderam; tudo a cada 2 h na Posição).

Onde pode errar um pouco (o inventário corrige):

- Devolução de cliente ou entrega cancelada que volta direto para o Full parece entrada. Dá para desfazer no extrato (`POST /api/stock/movements/[id]/undo`).
- Perda do ML (`lost`, avaria descartada) vira déficit e absorve a próxima entrada.
- Kit montado e enviado ao Full não baixa os componentes: o kit não é item de estoque.

## Custo por lote (`stock-lots.ts`)

- Cada entrada cria um `StockLot` com todos os campos fiscais de custo. A ativação cria o lote de abertura ao custo do cadastro.
- Toda saída de propriedade consome o lote mais antigo (`planConsumption`, puro). Entrada no Full, envio registrado à mão e "Voltou do Full" só mudam o lugar.
- **Quando o lote vigente zera**, o próximo passa a valer:
  - os `Product` das opções de venda do item recebem o custo novo, e a Lucratividade, a Central e a Calculadora pegam sozinhas;
  - cria um `DreProductCostLeveling` com o custo antigo, do dia seguinte ao último nivelamento (ou da criação do produto) até a véspera da troca. É a mesma regra da sugestão do cadastro, então DRE e Tributário continuam certos.
- Custo editado no cadastro depois da ativação corrige o lote vigente (`syncActiveLotCostFromProduct`).

## Inventário: cada produto congela na hora da contagem

Conta só o galpão (Depósito Flex/Agência + não separado). O Full nunca entra.

- **Criar** (`stock-counts.ts`) guarda a abertura e, por produto, o Total no galpão e o "a enviar" (vendido do galpão, ainda não despachado: está na prateleira). É o "Esperado" da folha.
- **Folha em PDF** (`stock-count-pdf.ts`): pode ser cega. A diferença não vai no papel.
- **Contar** (`stock-count-lines.ts`): a hora da primeira digitação de cada linha é a hora da contagem (`countedAt`). Corrigir o número mantém a hora. O **Recontar** (ao lado da hora) apaga a contagem e a hora no servidor na hora, e a próxima digitação marca a hora nova. Apagar pelo teclado só zera a hora se o campo em branco chegar a ser salvo: a tela salva depois de 1,2 s sem digitar, ou na hora com Enter ou ao sair do campo, uma gravação por vez (`components/stock/use-stock-count-autosave.ts`).
- **Aprovar** (`stock-count-approval.ts`, regra pura em `stock-count-timing.ts`):
  1. sincroniza as vendas (toda venda até agora precisa estar no livro);
  2. lê no ML a hora em que saiu cada envio que pode ter estado na prateleira (`status_history.date_shipped`, que só o formato antigo de `/shipments/{id}` traz);
  3. ajuste = contado − (Total no galpão na hora da contagem + a enviar naquela hora), aplicado sobre o saldo de agora.
  - Venda que saiu antes da contagem não desconta de novo; a que saiu depois baixa normalmente.
  - Para "na hora da contagem", venda e estorno valem pela hora do pedido; entrada, saída e ajuste, pela hora em que foram lançados (a data digitada pode ser retroativa).
  - A tela mostra uma prévia (`GET /api/stock/counts/[id]/preview`) antes de gravar. A aprovação confere que a contagem não mudou no meio (`count_changed`).
- **A caminho do Full** (`StockCountLine.inTransitQty`): mercadoria já despachada para o Full que o ML ainda não recebeu.
  - Ela não está mais na prateleira, mas continua no Total no galpão até a conta do Full ver a entrada.
  - Informada na contagem, ela soma ao contado: o inventário não a desconta agora, e a entrada no Full desconta uma vez só.
  - Exemplo: o sistema espera 80, você conta 30 e informa 50 a caminho → sem ajuste. Quando o Full recebe as 50, o galpão vai a 30.
  - Em branco, as 50 sairiam duas vezes (falta no inventário e entrada no Full).
  - A explicação que a tela mostra fica em `STOCK_COUNT_IN_TRANSIT` (`stock-labels.ts`).
- A diferença cai inteira no Não separado: o Depósito Flex/Agência é do ML e não muda. Se o galpão ficar abaixo dele, a prévia avisa para baixar o depósito no ML.
- Linha contada antes de dez/2026 não tem hora: vale a abertura.
- O que não foi contado (em branco) não ajusta.

## Ponte com os módulos por anúncio (`stock-bridge.ts`)

Compras, Kanban, detalhe do item e fechamento mensal usam `total = estoque do anúncio no ML + galpão`. Com o estoque ativado, o "galpão" de cada anúncio passa a sair do livro:

- anúncio Full: o Total no galpão inteiro;
- anúncio fora do Full: o Não separado (Total no galpão − depósito);
- só o anúncio principal do item recebe (as outras opções ficam com 0).

Isso acaba com a contagem em dobro do galpão digitado, que já incluía o depósito. Organização sem ativação segue como antes.

## Ativação (`stock-activation.ts`): automática

Não tem tela nem perguntas. Na primeira visita ao Estoque, a própria página ativa: `StockAutoActivation` chama `POST /api/stock/activation` (SSE), com a tela de bloqueio e o progresso.

1. **Preparar:** cria os itens a partir dos anúncios e lê o depósito e o Full no ML.
2. **Ativar** (uma transação): grava o saldo inicial do Total no galpão, os lotes de abertura ao custo do cadastro e a data de corte. Vendas anteriores não contam.

Regras:

- **Saldo inicial** (`stock-opening.ts`, puro): o maior entre o galpão digitado (que já incluía o depósito) e o depósito do ML. Nenhum produto começa com Não separado negativo.
  - A nota da movimentação de abertura diz de onde veio o número. Começa com "Confira:" quando o galpão estava digitado em mais de uma opção de venda ou era menor que o depósito.
  - O primeiro inventário confirma o saldo inicial (o guia "Como funciona o estoque" explica).
- **Sincronização:** começa "fresca", porque quem ativou acabou de ler tudo e o segundo plano não relê o ML logo em seguida.
- **Outra aba já ativou:** conta como sucesso.
- **"Parar" no meio:** não ativa. Os itens já criados ficam para a próxima vez.

## Multi-tenant

Todas as tabelas são tenant-scoped (`TENANT_SCOPED_MODELS`), inclusive `StockSyncState`: sem cron, nada varre todas as organizações.

## Limitações conhecidas

- **Org com mais de um seller:** a leitura do ML usa o token de quem está usando o ERP.
  - Os anúncios de outro seller da mesma org ficam com "—" até alguém daquele seller usar o ERP (ou o fechamento mensal rodar).
  - A ativação lê os anúncios de quem abriu o Estoque. Os de outro seller entram depois, com Total no galpão 0: confira com um inventário.
- **Ninguém usa o ERP:** nada roda. O primeiro acesso depois lê tudo desde o cursor, em fatias.
- **Variações antigas** (um MLB com várias variações): o estoque fica por anúncio.
- **Estoque negativo** (saiu mais do que entrou): as unidades excedentes não consomem lote. O inventário corrige.
- **Troca de custo por dia:** o dia da troca já usa o custo novo no DRE.
- **Conta do Full:** devolução que volta direto para o Full, perda do ML e kit enviado ao Full (ver "Entrada no Full").

## Testes e sondas

```bash
node --env-file=.env --import tsx --test "src/lib/stock/**/*.test.ts"
npx tsx scripts/probe-stock-ml.ts             # conta real, só leitura: UP, locations, nós, canais
npx tsx scripts/probe-full-inbound-timeline.ts --inventories=ID1,ID2   # operações do Full de alguns inventários
npx tsx scripts/probe-full-inbound-signal.ts  # o que marca a entrada no Full e a hora de despacho dos envios (tmp/)
```
