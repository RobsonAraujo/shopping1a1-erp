# Gatilhos de escala (SaaS)

Lista do que **não** precisa mudar agora, e o que mudar quando o volume
ou o faturamento justificarem. Não é backlog de feature — é “quando X
acontecer, faça Y”.

Isolamento por `organizationId`, auth e modelo de tenant atuais: [tenant-data-model.md](tenant-data-model.md).

---

## Status de catálogo: sem cron (2026-12)

O cron de catálogo (`POST /api/cron/catalog-competition`, 1×/hora, lote de
10 sellers) parou em produção em 15/12/2026 e não escalava: com mais de 10
sellers pagantes, ninguém era coberto de hora em hora. Ele foi **desligado**
junto com o Relatório de catálogo (`reportEnabled: false` em
`src/config/catalog-competition.ts`). A rota responde
`{ ok: true, disabled: true }` sem chamar o ML.

Hoje o status de catálogo só serve às **Ações do dia**, que o leem no próprio
"Atualizar" (`src/lib/catalog-report/status/catalog-status-refresh.ts`):

- 1 chamada `price_to_win` por anúncio de catálogo **ativo**, com
  concorrência limitada (`catalogCompetitionConfig.readConcurrency`);
- conta parada não gasta nada: sem "Atualizar", sem chamada.

O custo cresce com o uso, não com o número de clientes cadastrados.

| Sinal | O que fazer |
|-------|-------------|
| A rodada do "Atualizar" ficar lenta por causa do catálogo (etapa `catalog` no log `[rotina-refresh]`) | Medir antes. Depois subir `readConcurrency` com cuidado (cota compartilhada, seção abaixo). |
| Cliente pedir o Relatório de catálogo de volta (histórico, linha do tempo) | Seguir [catalog-report-religar.md](../plans/catalog-report-religar.md): cron por anúncio, frequência por status, cursor gravado antes de processar. Não religar o cron antigo. |
| 429 frequentes, ou headers de rate limit no teto | 1) logar os headers reais em `src/lib/mercadolibre/api.ts`; 2) pedir aumento de cota à ML (Developer Partner); 3) só então app ML por tenant (plano B). Detalhe na seção seguinte. |

Não criar um job no cron-job.org **por cliente**. Se um cron voltar, o
fan-out continua dentro do produto.

---

## Rate limit do app ML compartilhado

Todos os tenants compartilham a mesma cota de `MERCADOLIBRE_CLIENT_ID`
(`src/lib/mercadolibre/config.ts`) — investigado em 2026-08-21 na
[doc oficial de rate limit da Mercado Livre](https://developers.mercadolibre.com.ar/es_ar/rate-limit-error-429),
FAQ "¿El rate limit se aplica por IP, por Client ID o por usuario?":

- **Confirmado pela doc oficial:** o controle principal é **por Client ID
  (aplicação)**, não por seller/token. Um tenant com uso pesado (sync de
  catálogo grande, burst de chamadas) pode throttlar os outros — noisy-neighbor
  real, não teórico.
- **Não há número público de cota** — a ML não documenta um valor único
  (números como "1500 req/min" que aparecem em blogs de terceiros não vieram
  de fonte oficial e não devem ser usados como referência).
- **Caminho sancionado pra crescer:** a própria doc recomenda monitorar
  consumo por Client ID e solicitar aumento de cota ("equipe de integrações
  comerciais") com evidência de uso legítimo — é assim que integradores
  maiores (Bling, Tiny, Olist, etc.) operam, via "Developer Partner Program"
  da ML.
- **Ainda não sabemos** se a cota atual aguenta a escala alvo (~50 sellers) —
  não dá pra saber sem medir. Próximos passos, quando isso virar prioridade:
  1. Logar os headers de rate limit reais das respostas da API em
     `src/lib/mercadolibre/api.ts` pra ter o teto real do nosso `client_id`
     (não um número de blog).
  2. Com o dado em mãos, projetar a carga em 50 sellers e comparar com o
     headroom observado.
  3. Se estiver no limite, solicitar aumento de cota à ML antes de considerar
     qualquer redesenho de arquitetura (app por tenant é o plano B, só se a
     ML negar/limitar o aumento).
- **Decisão consciente:** não mexer nisso enquanto a base de tenants for
  pequena — item de atenção, não bloqueador.

---

## Quando o faturamento / operação crescer

| Sinal | O que fazer |
|-------|-------------|
| Cansou de mudar `organizations.status` no Prisma Studio / rota admin | Gateway (Stripe ou Mercado Pago) gravando `status` via webhook. A coluna já existe (`trialing` / `active` / `past_due` / `canceled`). |
| Precisa de contador ou 2º login na mesma empresa | Convite + `OrganizationMember`. Schema pronto; a sessão hoje é só OAuth ML (`mlUserId`). |
| Um cliente com **duas** contas Mercado Livre | Hoje `organization_ml_sellers.ml_user_id` é único no banco (1 seller = 1 org). Mudar isso é decisão de produto + schema, não um flag. |
| Compliance / auditoria de isolamento entre tenants | Postgres RLS por `organizationId`. Hoje o isolamento é na aplicação + `src/lib/db/db-tenant-guard.ts` (só operações em lote). |
| Relatório tributário / DRE de um cliente degradando os outros | Pooler, índices, timeout por request; no extremo, read replica. Não split de banco por tenant até doer de verdade. |

---

## O que **não** é gatilho

- Trocar o modelo “um banco, uma linha por tenant”.
- Subdomínio por cliente (`cliente.app.com`).
- Reescrever o login (sair do OAuth ML) só porque entrou o 20º usuário.
- App Mercado Livre por tenant **antes** de medir cota e pedir aumento à ML.
