import {
  findLevelingForOrderDate,
  findLevelingForSale,
  type DreProductCostLevelingRecord,
} from "@/lib/dre/cost-leveling/dre-product-cost-leveling-shared";
import { roundMoney } from "@/lib/pricing/financial-margin";
import {
  normalizeProductSku,
  type ResolvedProductPricing,
} from "@/lib/pricing/product-pricing";
import { resolveKitPricing, type KitComponent } from "@/lib/products/kit-data";

/**
 * Custo da época da venda na Lucratividade por período. Cada venda usa o
 * nivelamento do DRE que cobre o dia do pedido; sem nivelamento, o cadastro
 * atual. É a mesma regra do DRE e do Tributário, para a margem do período
 * bater com o Custo produto do DRE.
 */

/** Só os campos do nivelamento que a margem usa. */
export type PeriodLeveling = Pick<
  DreProductCostLevelingRecord,
  "sku" | "productMlItemId" | "startDate" | "endDate" | "pricingCost" | "extraCosts"
>;

/** Custo de uma unidade vendida num dia. */
type SaleDayCost = {
  pricingCost: number;
  extraCosts: number;
  /** `true` = veio de um nivelamento (custo da época), não do cadastro atual. */
  leveled: boolean;
};

/** `dayYmd` vazio = pedido sem data: usa o cadastro atual. */
type SaleDayCostResolver = (dayYmd: string) => SaleDayCost | null;

export type PeriodProductCost = {
  /** Custo médio por unidade das vendas do período. `null` quando alguma
   * unidade ficou sem custo (sem cadastro e fora de qualquer nivelamento):
   * o anúncio fica "Sem custo" e fora da média, como antes. */
  productCost: number | null;
  extraCosts: number | null;
  /** Unidades com o custo de um nivelamento (época da venda). */
  leveledUnits: number;
  /** Unidades sem custo nenhum. */
  missingUnits: number;
};

function yearMonthOf(dayYmd: string): { year: number; month: number } {
  return { year: Number(dayYmd.slice(0, 4)), month: Number(dayYmd.slice(5, 7)) };
}

/** Média por unidade: Σ (un. do dia × custo do dia) ÷ un. */
export function weightedPeriodCost(
  unitsByDay: ReadonlyMap<string, number>,
  costForDay: SaleDayCostResolver,
): PeriodProductCost {
  let units = 0;
  let costSum = 0;
  let extraSum = 0;
  let leveledUnits = 0;
  let missingUnits = 0;

  for (const [dayYmd, quantity] of unitsByDay) {
    if (quantity <= 0) continue;
    const cost = costForDay(dayYmd);
    if (!cost) {
      missingUnits += quantity;
      continue;
    }
    units += quantity;
    costSum += cost.pricingCost * quantity;
    extraSum += cost.extraCosts * quantity;
    if (cost.leveled) leveledUnits += quantity;
  }

  if (units === 0 && missingUnits === 0) {
    // Venda sem unidades (só receita): não há dia para nivelar.
    const cost = costForDay("");
    return {
      productCost: cost?.pricingCost ?? null,
      extraCosts: cost?.extraCosts ?? null,
      leveledUnits: 0,
      missingUnits: 0,
    };
  }
  if (missingUnits > 0) {
    return { productCost: null, extraCosts: null, leveledUnits, missingUnits };
  }
  return {
    productCost: roundMoney(costSum / units),
    extraCosts: roundMoney(extraSum / units),
    leveledUnits,
    missingUnits: 0,
  };
}

/**
 * Anúncio comum: o nivelamento do principal (opção de venda), depois o do
 * próprio anúncio; sem nivelamento, o cadastro. Custos extras do nivelamento
 * quando preenchidos, senão os do cadastro (regra do Tributário).
 */
function listingSaleDayCost(input: {
  itemId: string;
  principalId: string | null;
  sku: string | null;
  base: Pick<ResolvedProductPricing, "pricingCost" | "extraCosts"> | null;
  levelings: readonly PeriodLeveling[];
}): SaleDayCostResolver {
  const { itemId, principalId, sku, base, levelings } = input;
  return (dayYmd) => {
    const leveling = dayYmd
      ? findLevelingForSale(levelings, {
          itemId,
          principalId,
          sku: sku ?? "",
          orderDateYmd: dayYmd,
          ...yearMonthOf(dayYmd),
        })
      : null;
    if (leveling) {
      return {
        pricingCost: leveling.pricingCost,
        extraCosts: leveling.extraCosts ?? base?.extraCosts ?? 0,
        leveled: true,
      };
    }
    return base
      ? { pricingCost: base.pricingCost, extraCosts: base.extraCosts, leveled: false }
      : null;
  };
}

/**
 * Kit sem SKU próprio: cada componente é nivelado pelo texto do SKU (o
 * componente só tem SKU, como no DRE) e o kit soma a composição. Componente
 * sem cadastro nem nivelamento fica de fora, como hoje — o aviso "Kit
 * incompleto" já tira o anúncio da média.
 */
function kitSaleDayCost(input: {
  components: readonly KitComponent[];
  pricingBySku: ReadonlyMap<string, ResolvedProductPricing>;
  levelings: readonly PeriodLeveling[];
}): SaleDayCostResolver {
  const { components, pricingBySku, levelings } = input;
  return (dayYmd) => {
    const pricingForDay = new Map<string, ResolvedProductPricing>();
    const { year, month } = yearMonthOf(dayYmd);
    let leveled = false;
    for (const component of components) {
      const key = normalizeProductSku(component.sku);
      const base = pricingBySku.get(key);
      const leveling = dayYmd
        ? findLevelingForOrderDate(levelings, null, key, dayYmd, year, month)
        : null;
      if (leveling) {
        leveled = true;
        pricingForDay.set(key, {
          pricingCost: leveling.pricingCost,
          extraCosts: leveling.extraCosts ?? base?.extraCosts ?? 0,
          taxPercent: base?.taxPercent ?? 0,
        });
      } else if (base) {
        pricingForDay.set(key, base);
      }
    }
    const resolved = resolveKitPricing([...components], pricingForDay, new Map());
    return {
      pricingCost: resolved.productCost,
      extraCosts: resolved.extraCosts,
      leveled,
    };
  };
}

/** Custo médio das vendas de um anúncio no período (anúncio comum ou kit). */
export function resolvePeriodProductCost(input: {
  unitsByDay: ReadonlyMap<string, number>;
  itemId: string;
  /** Anúncio principal do produto (opções de venda); o próprio `itemId` se não for opção. */
  principalId: string | null;
  sku: string | null;
  /** Cadastro atual do anúncio; null = sem custo cadastrado. */
  base: Pick<ResolvedProductPricing, "pricingCost" | "extraCosts"> | null;
  /** Kit sem SKU próprio, com composição cadastrada. */
  kit: {
    components: readonly KitComponent[];
    pricingBySku: ReadonlyMap<string, ResolvedProductPricing>;
  } | null;
  levelings: readonly PeriodLeveling[];
}): PeriodProductCost {
  const resolver = input.kit
    ? kitSaleDayCost({ ...input.kit, levelings: input.levelings })
    : listingSaleDayCost(input);
  return weightedPeriodCost(input.unitsByDay, resolver);
}
