import { z } from "zod";

/** Mudou o formato abaixo? Suba: o resultado gravado na versão antiga é recalculado na próxima visita. */
export const CURVA_A_PAYLOAD_VERSION = 1;

const productSchema = z.object({
  /** Anúncio que mais vendeu entre os do produto (título, foto e link). */
  mlItemId: z.string(),
  title: z.string(),
  sku: z.string().nullable(),
  imageUrl: z.string().nullable(),
  /** Anúncios do produto e o principal de cada um: é por eles que se acha estoque, custo e prazo. */
  lookupIds: z.array(z.string()),
  revenue: z.number(),
  units: z.number(),
  /** % do faturamento da loja no período. */
  sharePercent: z.number(),
  previousRevenue: z.number(),
  /** Não estava na curva A do período anterior. */
  enteredCurve: z.boolean(),
  /** Faturamento em blocos de dias, do período anterior até o fim do atual. */
  trend: z.array(z.number()),
});

const leftProductSchema = productSchema.pick({
  mlItemId: true,
  title: true,
  sku: true,
  imageUrl: true,
  revenue: true,
  previousRevenue: true,
});

/** O que fica gravado em `CurvaASnapshot.payload`. */
export const curvaAPayloadSchema = z.object({
  /** Primeiro e último dia do período (`YYYY-MM-DD`). */
  periodStart: z.string(),
  periodEnd: z.string(),
  totalRevenue: z.number(),
  curveRevenue: z.number(),
  /** Produtos com venda no período. */
  sellingCount: z.number(),
  /** Produtos da curva A; `products` pode trazer menos (teto em `curvaAConfig.maxProducts`). */
  curveCount: z.number(),
  /** Houve venda no período anterior: dá para comparar. */
  hasPrevious: z.boolean(),
  products: z.array(productSchema),
  leftCurve: z.array(leftProductSchema),
});

export type CurvaAPayload = z.infer<typeof curvaAPayloadSchema>;
export type CurvaAProduct = z.infer<typeof productSchema>;
export type CurvaALeftProduct = z.infer<typeof leftProductSchema>;
