import { curvaAConfig } from "@/config/curva-a";

export type CurvaAStockInput = {
  revenue: number;
  units: number;
  enteredCurve: boolean;
  /** Galpão + Full. `null` = sem leitura (kit, estoque nunca aberto, falha no ML). */
  stockUnits: number | null;
  /** Custo unitário cadastrado. `null` = sem cadastro ou custo pendente. */
  unitCost: number | null;
  /** Dias entre pedir e ter o produto à venda. */
  leadTimeDays: number;
};

/** O único aviso do produto: o mais urgente. */
export type CurvaANotice =
  | { kind: "out_of_stock"; lostPerDay: number }
  | { kind: "low_stock"; daysOfStock: number; leadTimeDays: number }
  | { kind: "entered_curve" };

export type CurvaAStockInsight = {
  daysOfStock: number | null;
  /** Quanto custa completar o estoque para `reserveDays` dias de venda. */
  moneyToReserve: number | null;
  notice: CurvaANotice | null;
};

export function buildStockInsight(input: CurvaAStockInput): CurvaAStockInsight {
  const { periodDays, reserveDays } = curvaAConfig;
  const unitsPerDay = input.units / periodDays;
  const stock = input.stockUnits === null ? null : Math.max(0, input.stockUnits);

  const daysOfStock =
    stock === null || unitsPerDay <= 0 ? null : Math.floor(stock / unitsPerDay);
  const moneyToReserve =
    stock === null || input.unitCost === null
      ? null
      : Math.max(0, Math.ceil(unitsPerDay * reserveDays) - stock) * input.unitCost;

  return { daysOfStock, moneyToReserve, notice: pickNotice(input, stock, daysOfStock) };
}

function pickNotice(
  input: CurvaAStockInput,
  stock: number | null,
  daysOfStock: number | null,
): CurvaANotice | null {
  if (stock === 0) {
    return { kind: "out_of_stock", lostPerDay: input.revenue / curvaAConfig.periodDays };
  }
  // Acaba antes de dar tempo de repor.
  if (daysOfStock !== null && daysOfStock <= input.leadTimeDays) {
    return { kind: "low_stock", daysOfStock, leadTimeDays: input.leadTimeDays };
  }
  return input.enteredCurve ? { kind: "entered_curve" } : null;
}

export type CurvaAReserve = {
  /** Soma do dinheiro para guardar; `null` quando nenhum produto tem a conta. */
  total: number | null;
  /** Produtos fora da soma, por motivo (estoque primeiro: sem ele, o custo não resolve). */
  missingStock: number;
  missingCost: number;
};

export function summarizeReserve(
  products: ReadonlyArray<{
    stockUnits: number | null;
    moneyToReserve: number | null;
  }>,
): CurvaAReserve {
  const known = products.filter((product) => product.moneyToReserve !== null);
  const missingStock = products.filter((product) => product.stockUnits === null).length;
  return {
    total:
      known.length === 0
        ? null
        : known.reduce((total, product) => total + (product.moneyToReserve ?? 0), 0),
    missingStock,
    missingCost: products.length - known.length - missingStock,
  };
}
