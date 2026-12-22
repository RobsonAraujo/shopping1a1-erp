# Relatório de catálogo: como religar

> Escrito em 22/12/2026, quando o relatório foi desligado. Antes de começar, confira se os arquivos citados ainda batem: o código pode ter mudado.

---

## 1. Situação hoje

- O **Relatório de catálogo** (`/dashboard/catalog-report`) está desligado por `reportEnabled: false` em `src/config/catalog-competition.ts`. A nav esconde o item, as duas páginas mostram um aviso e as APIs respondem 404 (`src/lib/catalog-report/catalog-report-disabled.ts`).
- A rota do cron (`POST /api/cron/catalog-competition`) responde `{ ok: true, disabled: true }` sem chamar o ML.
- **Nada depende do relatório.** As Ações do dia leem o status no próprio "Atualizar" (`src/lib/catalog-report/status/catalog-status-refresh.ts`). Home, Compras e a página do anúncio não mostram mais o status de catálogo.
- Fica guardado, sem mudança: as páginas e os componentes de `src/components/catalog-report/`, as tabelas `catalog_competition_snapshots` e `catalog_competition_poll_runs`, o cursor `organization_ml_sellers.last_catalog_cron_polled_at` e o botão "Coletar snapshot agora" (`POST /api/ml/catalog-competition/snapshot`).
- `pollCatalogCompetitionForSeller` (`src/lib/catalog-report/catalog-competition-poll.ts`) já grava pelo mesmo escritor das Ações do dia. Não existe uma segunda cópia da gravação.

**Não basta virar `reportEnabled` para `true`.** Isso religaria o cron antigo, que não escala e parou em produção (seção 2).

---

## 2. Por que o cron antigo parou

O cron rodava 1×/hora e lia um lote de até 10 sellers por execução, um seller por vez, cada um com ~200 chamadas ao ML em série. Ele parou de atualizar em 15/12/2026.

Causa provável (hipótese a partir do código: os logs da Vercel não foram lidos):

1. A rota não declara `maxDuration`, então a Vercel corta a função no limite padrão.
2. O cursor `last_catalog_cron_polled_at` só é gravado no `finally` de cada seller. Quando a Vercel corta a função, o `finally` não roda.
3. Resultado: o seller mais pesado nunca tem o cursor gravado e fica sempre em primeiro na fila. Toda execução morre nele.

Além disso, mesmo funcionando, o desenho não escala: com N sellers pagantes, cada um esperava `ceil(N / 10)` horas. Com 50 sellers, um status a cada 5 horas.

---

## 3. Desenho proposto: cron por anúncio

A unidade de trabalho passa a ser o **anúncio**, não o seller. Cada tick lê os anúncios mais atrasados de todas as organizações, até acabar o orçamento de tempo.

### Frequência por status

| Status | Ler de novo depois de |
|---|---|
| Perdendo ou dividindo | 60 min |
| Ganhando | 120 min |
| Fora de competição (sem status, `listed`, etc.) | 1×/dia |

Quem está perdendo é lido mais vezes, porque é aí que o vendedor age. Os números ficam em `src/config/catalog-competition.ts`.

### O tick

- O cron-job.org chama a rota **a cada 5 min**, com `CRON_SECRET`. Continua **um** job só, nunca um por cliente.
- Cada tick tem um orçamento de **~45 s** e a rota declara `maxDuration` com folga acima disso.
- Escolhe os anúncios vencidos (`catalog_polled_at` + intervalo do status < agora), os mais atrasados primeiro, só de organizações `trialing` ou `active` e só `ml_status = 'active'`. Precisa de um índice para essa busca, criado na mesma migration.
- **Grava o cursor antes de processar**: marca os anúncios escolhidos como "em leitura" (ou avança o `catalog_polled_at` deles) antes de chamar o ML. Se a função for cortada, eles voltam para o fim da fila, e não para o começo.
- Um advisory lock do Postgres (`pg_try_advisory_lock`) impede dois ticks ao mesmo tempo. Se o lock estiver ocupado, o tick sai sem fazer nada.
- Lê com o mesmo escritor das Ações do dia (`refreshCatalogStatusOfItems`), agrupando os anúncios por organização (o token é do seller).
- Na primeira resposta **429**, o tick para e deixa o resto para o próximo.
- Um log por tick, agrupado: quantos anúncios, quantas organizações, quantos erros, tempo. Nada de log por anúncio.

### Descoberta

Uma vez por dia, por seller, lista os anúncios de catálogo (`fetchAllUserItemIds` + `/items/bulk`) e reconcilia os que sumiram do ML (`reconcileListingsGoneFromMl`). Isso tira a listagem completa do caminho de cada tick.

### Opcional: notificação do ML

O tópico `catalog_item_competition_status` é oficial. Ele daria o tempo real que o cron não dá. Custo: um endpoint público, que precisa de rate limit, de validar que o anúncio é da organização e de buscar o recurso de novo com o próprio token (o ML não assina a notificação). Só vale se algum cliente pedir tempo real.

---

## 4. Conta de custo

Exemplo com a única organização do banco local em 12/2026: 159 anúncios de catálogo no ar, 48 perdendo ou dividindo, 17 ganhando e 94 fora de competição.

| | Chamadas ao ML por dia, por seller |
|---|---|
| Perdendo ou dividindo: 48 × 24 | 1.152 |
| Ganhando: 17 × 12 | 204 |
| Fora de competição: 94 × 1 | 94 |
| Descoberta: `⌈159 / 20⌉` | 8 |
| **Total** | **~1.460** |

- Com 50 sellers parecidos: ~75 mil chamadas por dia, ~52 por minuto. A cota do app ML é compartilhada por todos os tenants e não tem número público: meça os headers de rate limit antes (ver [saas-scale-triggers.md](../architecture/saas-scale-triggers.md)).
- Infra: 288 ticks por dia, cada um com no máximo ~45 s de função, não importa quantos clientes. Estimativa de capacidade de um tick: concorrência 4 × 45 s ÷ ~0,3 s por chamada ≈ 600 chamadas. Confirme medindo o tempo real das chamadas antes de confiar nesse número.

---

## 5. Passo a passo para religar

1. Implementar o tick da seção 3 na rota do cron, com teste do tick (seleção dos vencidos, cursor antes de processar, parada em 429) e do caso negado (sem segredo → 401).
2. Medir os headers de rate limit do ML num ambiente de teste.
3. Virar `reportEnabled` para `true` e conferir as duas páginas no navegador: o item volta para a nav e o botão "Coletar snapshot agora" volta a funcionar.
4. Criar o job no cron-job.org (a cada 5 min) e acompanhar o log agrupado por alguns dias.
5. Se o cursor `last_catalog_cron_polled_at` não for mais usado, removê-lo em dois deploys (expand/contract, ver `docs/operations/production-migrations.md`).
