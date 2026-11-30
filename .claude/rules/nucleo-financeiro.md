---
paths:
  - "docs/CORE_BUSINESS_RULES.md"
  - "src/lib/pricing/**"
  - "src/lib/lucratividade/**"
  - "src/lib/calculadora/**"
  - "src/lib/rotina/**"
  - "src/lib/tax-report/**"
  - "src/lib/tax-incentives/**"
  - "src/lib/simples-nacional/**"
  - "src/lib/dre/**"
  - "src/lib/stock/stock-lots.ts"
  - "src/lib/products/product-data.ts"
  - "src/lib/products/product-tax-from-report.ts"
  - "src/lib/products/kit-data.ts"
  - "src/lib/mercadolibre/billing-*.ts"
  - "src/lib/mercadolibre/product-ads-metrics.ts"
  - "src/lib/mercadolibre/listing-fees.ts"
  - "src/lib/mercadolibre/seller-shipping-cost.ts"
  - "src/lib/mercadolibre/last-sale-fee-rebate.ts"
  - "src/lib/home/dashboard/home-widget-data.ts"
  - "src/components/dre/**"
  - "src/components/lucratividade/**"
  - "src/components/calculadora/**"
  - "src/components/rotina/**"
  - "src/components/relatorio-tributario/**"
  - "src/components/marketing/MarginCalculator.tsx"
  - "src/config/rotina.ts"
  - "src/**/*.reference.test.ts"
---

# Núcleo financeiro (regras protegidas)

Margem, preço, imposto e DRE são o núcleo do produto. A fonte oficial é [`docs/CORE_BUSINESS_RULES.md`](../../docs/CORE_BUSINESS_RULES.md): cada regra tem um ID (`LUC-01`, `TRI-05`, `DRE-07`…), a fórmula, um exemplo travado por teste e um status. **O comportamento atual é a referência até uma mudança ser aprovada.**

## Antes de mexer

1. Ache no registro o ID da regra que o arquivo implementa.
2. Se a mudança pode alterar **qualquer** resultado dessas regras (fórmula, %, alíquota, base de cálculo, ordem das operações, arredondamento, classificação de receita ou despesa, composição do preço, dado que alimenta a conta, schema), **pare** e apresente ao responsável pelo produto:
   1. **Como funciona hoje** (a regra do registro, com o ID).
   2. **O que será alterado**, com precisão.
   3. **Impacto:** módulos, telas, relatórios e indicadores afetados.
   4. **Comparação:** exemplo com o resultado atual × o proposto.
   5. **Motivo.**
   6. **Pedido de confirmação explícita.**
3. Só implemente depois de um "sim" explícito para aquela mudança. Silêncio, contexto ou pedido genérico ("melhora isso", "refatora o módulo") **não** é autorização. Aprovação de uma mudança não vale para outra.

## Nunca

- Alterar fórmula, margem, %, alíquota ou base de cálculo por iniciativa própria.
- Simplificar uma conta que parece complexa sem entender para que ela existe.
- Trocar uma regra tributária por "prática genérica" de mercado.
- Mudar a estrutura ou a classificação da DRE sem aprovação.
- Refatorar de um jeito que mude um resultado, mesmo em centavos.
- Criar uma segunda fórmula para algo que já tem regra no registro: procure antes e reuse (o motor de margem é um só: `computeFinancialMargin`).
- Assumir que duas fórmulas são equivalentes sem provar com o teste de referência.
- "Corrigir" um suposto erro de negócio (inclusive as divergências `DIV-xx` do registro) sem apresentar a divergência e ter aprovação.

Na dúvida entre uma melhoria técnica e uma regra protegida, a regra vence: **pare e pergunte**.

## Testes de referência

- `src/**/__tests__/*.reference.test.ts`: um `it` por exemplo, título começando pelo ID, valor exato. Rodam no `npm run test`; sozinhos com `npm run test:core`.
- Refatoração em área protegida: `npm run test:core` antes e depois. Um número diferente é mudança de regra, não ajuste de teste.
- **Valor esperado de teste de referência só muda com aprovação.** Quem muda registra no histórico da regra: data, o que mudou, motivo, quem aprovou, e o status passa a `ALTERAÇÃO APROVADA`.
- Regra nova ou exemplo novo validado: entra no registro e ganha teste de referência na mesma mudança.

## Ao terminar uma mudança aprovada

- Atualize a regra no registro (fórmula, exemplo, código, histórico, status) e, se for o caso, a divergência resolvida.
- Atualize o teste de referência com o novo valor aprovado.
- Diga na resposta final qual ID mudou e o antes × depois.

Validar uma regra (`PENDENTE DE VALIDAÇÃO` → `VALIDADA`) só acontece quando o responsável confirma fórmula e exemplo. Não marque como validada uma regra que você só deduziu do código.
