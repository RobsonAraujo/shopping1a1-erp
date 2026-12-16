import { prisma } from "@/lib/db/db";
import {
  DEFAULT_PIS_COFINS_PERCENT,
  normalizeProductSku,
  resolveProductPricing,
  type ProductRecordForPricing,
  type ResolvedProductPricing,
} from "@/lib/pricing/product-pricing";
import type {
  ProductTaxBasis,
  ProductTaxReportLookup,
} from "@/lib/products/product-tax-from-report";
import { loadListingGroups, type ListingGroups, type ListingOption } from "@/lib/products/listing-groups/listing-groups";
import { loadProductResolverMaps, resolveProductForLine } from "@/lib/products/product-resolver";
import {
  DEFAULT_WHOLESALE_REDUCTIONS,
  WHOLESALE_ANCHOR_MIN_PURCHASE_UNIT,
  type WholesaleReductionSettings,
} from "@/lib/pricing/wholesale-pricing";
import {
  stockReportUnitCostFromProduct,
  type StockReportProductInfo,
} from "@/lib/inventory/inventory-stock-report";
import type { CompanyTaxSettings, Product } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import { toMlListingThumbnailUrl } from "@/lib/mercadolibre/listings/item-image";

function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function productToPricingRecord(product: Product): ProductRecordForPricing {
  return {
    unitCostNf: decimalToNumber(product.unitCostNf) ?? 0,
    purchaseIcmsPercent: decimalToNumber(product.purchaseIcmsPercent) ?? 0,
    hasIcmsSt: product.hasIcmsSt,
    purchaseCostWithSt: decimalToNumber(product.purchaseCostWithSt),
    ipiPercent: decimalToNumber(product.ipiPercent) ?? 0,
    extraCosts: decimalToNumber(product.extraCosts) ?? 0,
    isMonophasic: product.isMonophasic,
    saleIcmsPercent: decimalToNumber(product.saleIcmsPercent) ?? 0,
  };
}

export type ProductView = ProductRecordForPricing & {
  mlItemId: string;
  /** Espelho de exibição do anúncio — pode ficar desatualizado, nunca é identidade. */
  sku: string | null;
  ncm: string | null;
  isImported: boolean;
  /** "Não se aplica a este produto" no incentivo de ICMS do NCM (`IcmsIncentive`). */
  icmsIncentiveExcluded: boolean;
  pricingCost: number | null;
  /** % médio operacional de imposto vindo do relatório tributário (null = sem dados para o SKU). */
  taxPercent: number | null;
  /** Data (ISO) em que o snapshot usado para taxPercent foi gerado/recalculado. */
  taxPercentGeneratedAt: string | null;
  /** Mês/ano do relatório tributário de onde veio taxPercent (pode ser um mês anterior ao mais recente). */
  taxPercentYear: number | null;
  taxPercentMonth: number | null;
  /** `rolling30d` = vendas dos últimos 30 dias; `month` = % do mês mais recente em que o anúncio vendeu. */
  taxPercentBasis: ProductTaxBasis | null;
  /** Dias (`YYYY-MM-DD`) das vendas somadas, quando `taxPercentBasis` = `rolling30d`. */
  taxPercentPeriodFrom: string | null;
  taxPercentPeriodTo: string | null;
  pmaPrice: number | null;
  createdAt: string;
  updatedAt: string;
  /** Thumbnail do anúncio ML (snapshot em `Listing.imageUrlSnapshot`) — null se o anúncio ainda não foi sincronizado. */
  imageUrl: string | null;
  /** Título do anúncio (`Listing.titleSnapshot`). Só a lista de Meus Produtos
   * preenche; as respostas de criar/editar não trazem. */
  title?: string | null;
  supplierId: string | null;
  supplierName: string | null;
  /** `false` = inativado pelo usuário — some das telas operacionais, mas
   * continua contando para relatórios históricos. */
  active: boolean;
  /** `true` = veio do import em massa e ainda não teve custo real preenchido. */
  needsCostReview: boolean;
  /**
   * Opções de venda do produto (outros MLBs do mesmo produto físico), o
   * principal primeiro. Só quando há mais de uma; o cadastro vale para todas.
   */
  options?: ListingOption[];
};

export function buildProductView(
  product: Product,
  pisCofinsPercent: number,
  taxFromReport?: ProductTaxReportLookup,
  companyTaxContext?: {
    taxRegime: CompanySettings["taxRegime"];
    simplesAliquotaEfetivaPercent: number | null;
  },
  imageUrl: string | null = null,
  supplier: { id: string; name: string } | null = null,
): ProductView {
  const record = productToPricingRecord(product);
  const resolved = resolveProductPricing(record, pisCofinsPercent);
  const isSimples = companyTaxContext?.taxRegime === "SIMPLES";
  const reportTax =
    taxFromReport?.byMlItemId.get(product.mlItemId) ??
    (product.sku
      ? taxFromReport?.bySku.get(normalizeProductSku(product.sku))
      : undefined);
  return {
    mlItemId: product.mlItemId,
    sku: product.sku,
    ncm: product.ncm,
    ...record,
    isImported: product.isImported,
    icmsIncentiveExcluded: product.icmsIncentiveExcluded,
    pricingCost: resolved?.pricingCost ?? null,
    taxPercent: isSimples
      ? (companyTaxContext?.simplesAliquotaEfetivaPercent ?? null)
      : (reportTax?.taxPercent ?? null),
    taxPercentGeneratedAt: isSimples ? null : (reportTax?.generatedAt ?? null),
    taxPercentYear: isSimples ? null : (reportTax?.year ?? null),
    taxPercentMonth: isSimples ? null : (reportTax?.month ?? null),
    taxPercentBasis: isSimples ? null : (reportTax?.basis ?? null),
    taxPercentPeriodFrom: isSimples ? null : (reportTax?.periodFrom ?? null),
    taxPercentPeriodTo: isSimples ? null : (reportTax?.periodTo ?? null),
    pmaPrice: decimalToNumber(product.pmaPrice),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    imageUrl,
    supplierId: supplier?.id ?? null,
    supplierName: supplier?.name ?? null,
    active: product.active,
    needsCostReview: product.needsCostReview,
  };
}

export type ListingSnapshot = { imageUrl: string | null; title: string | null };

/**
 * Miniatura e título de cada anúncio, numa query só, resolvidos pela
 * identidade do anúncio (`Listing.mlItemId` é PK — join exato, sem desempate).
 *
 * Antes o join era pelo texto de SKU (`Listing.skuSnapshot == Product.sku`):
 * como `skuSnapshot` é ressincronizado a cada varredura do catálogo e
 * `Product.sku` não, trocar o SKU no anúncio fazia a miniatura simplesmente
 * sumir da tela.
 */
export async function loadListingSnapshotsByMlItemId(
  organizationId: string,
  mlItemIds: string[],
): Promise<Map<string, ListingSnapshot>> {
  const unique = [...new Set(mlItemIds.filter(Boolean))];
  if (unique.length === 0) return new Map();

  const listings = await prisma.listing.findMany({
    where: { organizationId, mlItemId: { in: unique } },
    select: { mlItemId: true, imageUrlSnapshot: true, titleSnapshot: true },
  });

  const byMlItemId = new Map<string, ListingSnapshot>();
  for (const listing of listings) {
    byMlItemId.set(listing.mlItemId, {
      imageUrl: listing.imageUrlSnapshot
        ? toMlListingThumbnailUrl(listing.imageUrlSnapshot)
        : null,
      title: listing.titleSnapshot?.trim() || null,
    });
  }
  return byMlItemId;
}

export async function loadListingImageUrlsByMlItemId(
  organizationId: string,
  mlItemIds: string[],
): Promise<Map<string, string>> {
  const snapshots = await loadListingSnapshotsByMlItemId(organizationId, mlItemIds);
  const byMlItemId = new Map<string, string>();
  for (const [mlItemId, snapshot] of snapshots) {
    if (snapshot.imageUrl) byMlItemId.set(mlItemId, snapshot.imageUrl);
  }
  return byMlItemId;
}

export async function listingImageUrlForMlItemId(
  organizationId: string,
  mlItemId: string,
): Promise<string | null> {
  const byMlItemId = await loadListingImageUrlsByMlItemId(organizationId, [mlItemId]);
  return byMlItemId.get(mlItemId) ?? null;
}

export type CompanySettings = {
  pisCofinsPercent: number;
  taxRegime: "LUCRO_REAL" | "LUCRO_PRESUMIDO" | "SIMPLES";
  simplesAliquotaEfetivaPercent: number | null;
} & WholesaleReductionSettings;

function rowToCompanySettings(row: CompanyTaxSettings): CompanySettings {
  const fromRates =
    (decimalToNumber(row.pisRatePercent) ?? 0) +
    (decimalToNumber(row.cofinsRatePercent) ?? 0);
  return {
    pisCofinsPercent:
      fromRates > 0
        ? fromRates
        : (decimalToNumber(row.pisCofinsPercent) ?? DEFAULT_PIS_COFINS_PERCENT),
    taxRegime: row.taxRegime as CompanySettings["taxRegime"],
    simplesAliquotaEfetivaPercent: decimalToNumber(row.simplesAliquotaEfetivaPercent),
    level1ReductionPercent:
      decimalToNumber(row.wholesaleLevel1ReductionPercent) ??
      DEFAULT_WHOLESALE_REDUCTIONS.level1ReductionPercent,
    level2ReductionPercent:
      decimalToNumber(row.wholesaleLevel2ReductionPercent) ??
      DEFAULT_WHOLESALE_REDUCTIONS.level2ReductionPercent,
    level3ReductionPercent:
      decimalToNumber(row.wholesaleLevel3ReductionPercent) ??
      DEFAULT_WHOLESALE_REDUCTIONS.level3ReductionPercent,
    level1MinPurchaseUnit: WHOLESALE_ANCHOR_MIN_PURCHASE_UNIT,
    level2MinPurchaseUnit:
      row.wholesaleLevel2MinPurchaseUnit ??
      DEFAULT_WHOLESALE_REDUCTIONS.level2MinPurchaseUnit,
    level3MinPurchaseUnit:
      row.wholesaleLevel3MinPurchaseUnit ??
      DEFAULT_WHOLESALE_REDUCTIONS.level3MinPurchaseUnit,
  };
}

export function validateWholesaleReductionPercent(value: unknown): string | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    return "Redução deve ser entre 0 e 100";
  }
  return null;
}

export async function getCompanySettings(
  organizationId: string,
): Promise<CompanySettings> {
  const row = await prisma.companyTaxSettings.findUnique({
    where: { organizationId },
  });
  if (!row) {
    return {
      pisCofinsPercent: DEFAULT_PIS_COFINS_PERCENT,
      taxRegime: "LUCRO_REAL",
      simplesAliquotaEfetivaPercent: null,
      ...DEFAULT_WHOLESALE_REDUCTIONS,
    };
  }
  return rowToCompanySettings(row);
}

export async function ensureCompanySettings(
  organizationId: string,
): Promise<CompanySettings> {
  const existing = await prisma.companyTaxSettings.findUnique({
    where: { organizationId },
  });
  if (existing) {
    return rowToCompanySettings(existing);
  }
  const created = await prisma.companyTaxSettings.create({
    data: {
      organizationId,
      pisCofinsPercent: DEFAULT_PIS_COFINS_PERCENT,
      wholesaleLevel1ReductionPercent:
        DEFAULT_WHOLESALE_REDUCTIONS.level1ReductionPercent,
      wholesaleLevel2ReductionPercent:
        DEFAULT_WHOLESALE_REDUCTIONS.level2ReductionPercent,
      wholesaleLevel3ReductionPercent:
        DEFAULT_WHOLESALE_REDUCTIONS.level3ReductionPercent,
      wholesaleLevel1MinPurchaseUnit:
        DEFAULT_WHOLESALE_REDUCTIONS.level1MinPurchaseUnit,
      wholesaleLevel2MinPurchaseUnit:
        DEFAULT_WHOLESALE_REDUCTIONS.level2MinPurchaseUnit,
      wholesaleLevel3MinPurchaseUnit:
        DEFAULT_WHOLESALE_REDUCTIONS.level3MinPurchaseUnit,
    },
  });
  return rowToCompanySettings(created);
}

export async function getCompanyPisCofinsPercent(
  organizationId: string,
): Promise<number> {
  const settings = await getCompanySettings(organizationId);
  return settings.pisCofinsPercent;
}

export type ProductPricingLookup = {
  /** Lookup por identidade (mlItemId) — preferir este; sku-texto não é mais único, `bySku` é só fallback pra linha sem itemId resolvido (ex.: componente de kit, que só tem sku). */
  byMlItemId: Map<string, ResolvedProductPricing>;
  bySku: Map<string, ResolvedProductPricing>;
};

/**
 * Indexa produtos já buscados por identidade (mlItemId, sempre 1:1) e por
 * sku-texto (fallback — `Product.sku` não é único, "primeiro que chega"
 * quando duas linhas colidem, igual a todo fallback por sku deste módulo).
 */
export function indexProductPricingLookup(
  products: Product[],
  pisCofins: number,
): ProductPricingLookup {
  const byMlItemId = new Map<string, ResolvedProductPricing>();
  const bySku = new Map<string, ResolvedProductPricing>();
  for (const product of products) {
    const record = productToPricingRecord(product);
    const resolved = resolveProductPricing(record, pisCofins);
    if (!resolved) continue;
    byMlItemId.set(product.mlItemId, resolved);
    if (product.sku && !bySku.has(product.sku)) {
      bySku.set(product.sku, resolved);
    }
  }
  return { byMlItemId, bySku };
}

/**
 * Opções de venda: o anúncio que é opção de outro (mesmo produto físico)
 * passa a responder com o cadastro do principal em `byMlItemId`; e, no
 * índice por SKU ("primeiro que chega"), o cadastro do principal chega
 * antes do cadastro duplicado de uma opção.
 */
export function applyPrincipalsToPricingLookup(
  lookup: ProductPricingLookup,
  requestedMlItemIds: readonly string[],
  groups: ListingGroups,
): ProductPricingLookup {
  for (const id of requestedMlItemIds) {
    const principal = groups.principalOf(id);
    if (principal === id) continue;
    const pricing = lookup.byMlItemId.get(principal);
    if (pricing) lookup.byMlItemId.set(id, pricing);
  }
  return lookup;
}

export async function loadProductsMapBySku(
  organizationId: string,
  skus: string[],
  mlItemIds: string[] = [],
  options?: { groups?: ListingGroups },
): Promise<ProductPricingLookup> {
  const normalized = [
    ...new Set(skus.map((s) => normalizeProductSku(s)).filter(Boolean)),
  ];
  const uniqueMlItemIds = [...new Set(mlItemIds.filter(Boolean))];
  if (normalized.length === 0 && uniqueMlItemIds.length === 0) {
    return { byMlItemId: new Map(), bySku: new Map() };
  }

  const [pisCofins, groups] = await Promise.all([
    getCompanyPisCofinsPercent(organizationId),
    options?.groups ?? loadListingGroups(organizationId),
  ]);
  const principalIds = uniqueMlItemIds.map((id) => groups.principalOf(id));
  const lookupIds = [...new Set([...uniqueMlItemIds, ...principalIds])];
  const products = await prisma.product.findMany({
    where: {
      organizationId,
      // Produto "pendente de custo" (import em massa, unitCostNf=0 ainda não
      // revisado) não deve contaminar DRE/Lucratividade — tratado como se
      // não tivesse Product cadastrado, igual a um mlItemId nunca importado.
      needsCostReview: false,
      OR: [
        ...(normalized.length > 0 ? [{ sku: { in: normalized } }] : []),
        ...(lookupIds.length > 0 ? [{ mlItemId: { in: lookupIds } }] : []),
      ],
    },
  });
  const principalsFirst = [...products].sort(
    (a, b) => Number(groups.isOption(a.mlItemId)) - Number(groups.isOption(b.mlItemId)),
  );

  return applyPrincipalsToPricingLookup(
    indexProductPricingLookup(principalsFirst, pisCofins),
    uniqueMlItemIds,
    groups,
  );
}

function productToStockReportInfo(product: {
  ncm: string | null;
  unitCostNf: unknown;
  purchaseIcmsPercent: unknown;
  hasIcmsSt: boolean;
  purchaseCostWithSt: unknown;
  ipiPercent: unknown;
}): StockReportProductInfo {
  const unitCostNf = decimalToNumber(product.unitCostNf) ?? 0;
  const purchaseIcmsPercent = decimalToNumber(product.purchaseIcmsPercent) ?? 0;
  const purchaseCostWithSt = decimalToNumber(product.purchaseCostWithSt);
  const ipiPercent = decimalToNumber(product.ipiPercent) ?? 0;
  return {
    ncm: product.ncm,
    hasIcmsSt: product.hasIcmsSt,
    unitCost: stockReportUnitCostFromProduct({
      unitCostNf,
      purchaseIcmsPercent,
      hasIcmsSt: product.hasIcmsSt,
      purchaseCostWithSt,
      ipiPercent,
    }),
  };
}

/**
 * Custo/NCM por `mlItemId` (1:1 real) — usada pelo cron de fechamento de
 * estoque (que agrupa por SKU só na hora de montar o relatório, a partir do
 * snapshot já congelado) e pelo Potencial de faturamento, onde cada
 * anúncio precisa do seu próprio custo mesmo que dois anúncios compartilhem
 * o mesmo texto de SKU exibido (`Product.sku` não é único).
 */
export async function loadStockReportProductsByMlItemId(
  organizationId: string,
  mlItemIds: string[],
): Promise<Map<string, StockReportProductInfo>> {
  const uniqueIds = [...new Set(mlItemIds)];
  if (uniqueIds.length === 0) return new Map();
  const maps = await loadProductResolverMaps(
    organizationId,
    uniqueIds.map((itemId) => ({ itemId })),
  );

  const result = new Map<string, StockReportProductInfo>();
  for (const itemId of uniqueIds) {
    const resolution = resolveProductForLine({ itemId }, maps);
    if (!resolution.product) continue;
    result.set(itemId, productToStockReportInfo(resolution.product));
  }
  return result;
}

export type ProductWriteInput = {
  mlItemId: string;
  sku: string;
  ncm?: string | null;
  unitCostNf: number;
  /** Campos fiscais de Lucro Real — opcionais: omitidos numa edição preservam o
   * valor já gravado (empresa Simples Nacional não os expõe no formulário). */
  purchaseIcmsPercent?: number;
  hasIcmsSt?: boolean;
  purchaseCostWithSt?: number | null;
  ipiPercent?: number;
  extraCosts: number;
  isMonophasic?: boolean;
  isImported?: boolean;
  saleIcmsPercent?: number;
  pmaPrice?: number | null;
  supplierId?: string | null;
  /** "Não se aplica a este produto" no incentivo de ICMS do NCM. */
  icmsIncentiveExcluded?: boolean;
};

export function validateProductInput(
  input: ProductWriteInput,
): string | null {
  if (!input.mlItemId?.trim()) return "Selecione um anúncio do Mercado Livre";
  if (!Number.isFinite(input.unitCostNf) || input.unitCostNf < 0) {
    return "Custo unitário NF inválido";
  }
  if (input.purchaseIcmsPercent !== undefined) {
    if (
      !Number.isFinite(input.purchaseIcmsPercent) ||
      input.purchaseIcmsPercent < 0 ||
      input.purchaseIcmsPercent > 100
    ) {
      return "ICMS de compra inválido";
    }
  }
  if (input.hasIcmsSt) {
    if (
      input.purchaseCostWithSt === null ||
      input.purchaseCostWithSt === undefined ||
      !Number.isFinite(input.purchaseCostWithSt) ||
      input.purchaseCostWithSt < 0
    ) {
      return "Informe o custo com ICMS-ST";
    }
  }
  if (input.ipiPercent !== undefined) {
    if (!Number.isFinite(input.ipiPercent) || input.ipiPercent < 0) {
      return "IPI inválido";
    }
  }
  if (!Number.isFinite(input.extraCosts) || input.extraCosts < 0) {
    return "Custos extras inválidos";
  }
  if (input.saleIcmsPercent !== undefined) {
    if (
      !Number.isFinite(input.saleIcmsPercent) ||
      input.saleIcmsPercent < 0 ||
      input.saleIcmsPercent > 100
    ) {
      return "ICMS de venda inválido";
    }
  }
  if (
    input.pmaPrice !== null &&
    input.pmaPrice !== undefined &&
    (!Number.isFinite(input.pmaPrice) || input.pmaPrice <= 0)
  ) {
    return "PMA inválido";
  }
  return null;
}

/** Para criação (POST) — campo omitido vira 0/false explícito no registro novo. */
export function productWriteToPrismaData(
  organizationId: string,
  input: ProductWriteInput,
) {
  const sku = normalizeProductSku(input.sku) || null;
  const hasIcmsSt = input.hasIcmsSt ?? false;
  return {
    mlItemId: input.mlItemId,
    organizationId,
    sku,
    ncm: input.ncm?.trim() || null,
    unitCostNf: input.unitCostNf,
    purchaseIcmsPercent: input.purchaseIcmsPercent ?? 0,
    hasIcmsSt,
    purchaseCostWithSt: hasIcmsSt ? (input.purchaseCostWithSt ?? null) : null,
    ipiPercent: input.ipiPercent ?? 0,
    extraCosts: input.extraCosts,
    isMonophasic: input.isMonophasic ?? false,
    isImported: input.isImported ?? false,
    saleIcmsPercent: input.saleIcmsPercent ?? 0,
    pmaPrice: input.pmaPrice ?? null,
    supplierId: input.supplierId || null,
    icmsIncentiveExcluded: input.icmsIncentiveExcluded ?? false,
  };
}

/**
 * Para edição (PATCH) — campo omitido não entra no objeto `data`, então o
 * Prisma não toca a coluna e o valor já gravado é preservado (ex.: empresa
 * migrou de Lucro Real para Simples Nacional e não reenvia mais esses campos).
 */
export function productPatchToPrismaData(
  input: ProductWriteInput,
): Prisma.ProductUpdateInput {
  const data: Prisma.ProductUpdateInput = {
    unitCostNf: input.unitCostNf,
    extraCosts: input.extraCosts,
    // Qualquer save pelo formulário de edição completo conta como "revisado"
    // — limpa a flag de import em massa automaticamente, sem endpoint extra.
    needsCostReview: false,
  };
  if (input.ncm !== undefined) data.ncm = input.ncm?.trim() || null;
  if (input.purchaseIcmsPercent !== undefined) {
    data.purchaseIcmsPercent = input.purchaseIcmsPercent;
  }
  if (input.hasIcmsSt !== undefined) {
    data.hasIcmsSt = input.hasIcmsSt;
    data.purchaseCostWithSt = input.hasIcmsSt ? (input.purchaseCostWithSt ?? null) : null;
  }
  if (input.ipiPercent !== undefined) data.ipiPercent = input.ipiPercent;
  if (input.isMonophasic !== undefined) data.isMonophasic = input.isMonophasic;
  if (input.isImported !== undefined) data.isImported = input.isImported;
  if (input.saleIcmsPercent !== undefined) data.saleIcmsPercent = input.saleIcmsPercent;
  if (input.pmaPrice !== undefined) data.pmaPrice = input.pmaPrice ?? null;
  if (input.icmsIncentiveExcluded !== undefined) {
    data.icmsIncentiveExcluded = input.icmsIncentiveExcluded;
  }
  if (input.supplierId !== undefined) {
    data.supplier = input.supplierId
      ? { connect: { id: input.supplierId } }
      : { disconnect: true };
  }
  return data;
}

/**
 * Campos do produto cobertos pelo nivelamento de custo do DRE (todos exceto
 * NCM, que é classificação fiscal fixa e não varia no tempo).
 */
export type LevelableProductValues = {
  hasIcmsSt: boolean;
  unitCostNf: number;
  purchaseCostWithSt: number | null;
  ipiPercent: number;
  purchaseIcmsPercent: number;
  extraCosts: number;
  isMonophasic: boolean;
  saleIcmsPercent: number;
  isImported: boolean;
  pmaPrice: number | null;
};

export type LevelableProductFieldKey = keyof LevelableProductValues;

function amountsMatch(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.000_001;
}

function toLevelableValues(product: Product): LevelableProductValues {
  return {
    hasIcmsSt: product.hasIcmsSt,
    unitCostNf: decimalToNumber(product.unitCostNf) ?? 0,
    purchaseCostWithSt: decimalToNumber(product.purchaseCostWithSt),
    ipiPercent: decimalToNumber(product.ipiPercent) ?? 0,
    purchaseIcmsPercent: decimalToNumber(product.purchaseIcmsPercent) ?? 0,
    extraCosts: decimalToNumber(product.extraCosts) ?? 0,
    isMonophasic: product.isMonophasic,
    saleIcmsPercent: decimalToNumber(product.saleIcmsPercent) ?? 0,
    isImported: product.isImported,
    pmaPrice: decimalToNumber(product.pmaPrice),
  };
}

/**
 * Compara o estado anterior do produto (antes do PATCH) com a edição
 * validada e retorna quais campos niveláveis mudaram de fato — só os que
 * vieram no payload (regime Simples Nacional omite os fiscais de Lucro
 * Real; omitido = preservado no banco, não é "mudança"). `previousValues`
 * traz o snapshot completo de antes (não só os campos que mudaram), pra
 * pré-preencher um nivelamento cobrindo o período anterior à edição.
 */
export function diffLevelableProductFields(
  before: Product,
  input: ProductWriteInput,
): {
  changedFields: LevelableProductFieldKey[];
  previousValues: LevelableProductValues;
} {
  const previousValues = toLevelableValues(before);
  const changedFields: LevelableProductFieldKey[] = [];

  if (!amountsMatch(input.unitCostNf, previousValues.unitCostNf)) {
    changedFields.push("unitCostNf");
  }
  if (!amountsMatch(input.extraCosts, previousValues.extraCosts)) {
    changedFields.push("extraCosts");
  }
  if (
    input.purchaseIcmsPercent !== undefined &&
    !amountsMatch(input.purchaseIcmsPercent, previousValues.purchaseIcmsPercent)
  ) {
    changedFields.push("purchaseIcmsPercent");
  }
  // hasIcmsSt/purchaseCostWithSt sempre andam juntos — mesma convenção de
  // `productPatchToPrismaData` (purchaseCostWithSt só é gravado quando
  // hasIcmsSt vem no payload).
  if (input.hasIcmsSt !== undefined) {
    const nextPurchaseCostWithSt = input.hasIcmsSt
      ? (input.purchaseCostWithSt ?? null)
      : null;
    if (input.hasIcmsSt !== previousValues.hasIcmsSt) {
      changedFields.push("hasIcmsSt");
    }
    const costChanged =
      nextPurchaseCostWithSt === null || previousValues.purchaseCostWithSt === null
        ? nextPurchaseCostWithSt !== previousValues.purchaseCostWithSt
        : !amountsMatch(nextPurchaseCostWithSt, previousValues.purchaseCostWithSt);
    if (costChanged) changedFields.push("purchaseCostWithSt");
  }
  if (
    input.ipiPercent !== undefined &&
    !amountsMatch(input.ipiPercent, previousValues.ipiPercent)
  ) {
    changedFields.push("ipiPercent");
  }
  if (
    input.isMonophasic !== undefined &&
    input.isMonophasic !== previousValues.isMonophasic
  ) {
    changedFields.push("isMonophasic");
  }
  if (
    input.isImported !== undefined &&
    input.isImported !== previousValues.isImported
  ) {
    changedFields.push("isImported");
  }
  if (
    input.saleIcmsPercent !== undefined &&
    !amountsMatch(input.saleIcmsPercent, previousValues.saleIcmsPercent)
  ) {
    changedFields.push("saleIcmsPercent");
  }
  if (input.pmaPrice !== undefined) {
    const nextPma = input.pmaPrice ?? null;
    const pmaChanged =
      nextPma === null || previousValues.pmaPrice === null
        ? nextPma !== previousValues.pmaPrice
        : !amountsMatch(nextPma, previousValues.pmaPrice);
    if (pmaChanged) changedFields.push("pmaPrice");
  }

  return { changedFields, previousValues };
}
