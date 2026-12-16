"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Barcode,
  Coins,
  Info,
  Landmark,
  Package,
  RefreshCw,
  Tag,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { KitsModal } from "@/components/products/KitsModal";
import { ImportAllProductsModal } from "@/components/products/ImportAllProductsModal";
import { DeactivateProductDialog } from "@/components/shared/listings/DeactivateProductDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Switch } from "@/components/ui/switch";
import { FormInput } from "@/components/ui/form-input";
import { useApiResource } from "@/hooks/use-api-resource";
import type { SupplierRow } from "@/components/fornecedores/FornecedoresClient";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ProductsTable } from "@/components/products/products-table";
import { ProductsHeaderActions } from "@/components/products/list/ProductsHeaderActions";
import { ProductsTaxNote } from "@/components/products/list/ProductsTaxNote";
import { ProductsToolbar } from "@/components/products/list/ProductsToolbar";
import {
  SIMPLES_TAX_EXPLAINER,
  formatPricingCostExplainer,
  productTaxExplainer,
} from "@/components/products/list/product-explainers";
import { useProductListFilters } from "@/components/products/list/use-product-list-filters";
import {
  IcmsIncentiveCard,
  IcmsIncentiveNcmNotice,
  type IcmsIncentiveExclusion,
  type IcmsIncentiveProductRef,
} from "@/components/products/IcmsIncentiveField";
import { ProductLevelingSuggestionSheet } from "@/components/products/ProductLevelingSuggestionSheet";
import type { DreProductCostLevelingFormValues } from "@/components/dre/cost-leveling/DreProductCostLevelingFields";
import { UserFeedback } from "@/components/ui/user-feedback";
import type { ProductSortKey } from "@/components/products/products-table/types";
import { useTableSort } from "@/hooks/use-table-sort";
import {
  MaskedMoneyField,
  MaskedPercentField,
} from "@/components/shared/FinancialCostInputFields";
import { readApiError } from "@/lib/api/api-client-error";
import type { ProductView } from "@/lib/products/product-data";
import type { ProductSituation } from "@/lib/products/product-list-filters";
import { requestProductActive } from "@/lib/products/status/product-status-client";
import {
  listingOptionsSummary,
  type ListingOptionChip,
} from "@/lib/products/listing-groups/listing-option-label";
import {
  formatFinancialMoney,
  formatFinancialPercent,
} from "@/lib/pricing/financial-margin";
import { computeEffectivePricingCost } from "@/lib/pricing/product-pricing";
import { normalizeNcm } from "@/lib/tax-incentives/ncm";
import type { IcmsIncentiveScreenData } from "@/lib/tax-incentives/types";
import { cn } from "@/lib/utils";

type TaxRegime = "LUCRO_REAL" | "LUCRO_PRESUMIDO" | "SIMPLES";

type ProductsResponse = {
  products: ProductView[];
  pisCofinsPercent: number;
  taxRegime: TaxRegime;
  simplesAliquotaEfetivaPercent: number | null;
  taxReportGeneratedAt: string | null;
  /** Janela de 30 dias do imposto (null = Tributário ainda sem totais diários). */
  taxWindow: { from: string; to: string } | null;
  /** Cadastros de opção de venda (mostrados dentro do principal, sem efeito nos cálculos). */
  duplicateOptionCount?: number;
  /** Desses, os ainda com custo pendente (vindos do "Importar todos"). */
  pendingDuplicateOptionCount?: number;
};

/** Opções de venda que um cadastro novo cobre (vindas da sugestão de importação). */
type CreateOptions = Array<{ mlItemId: string; listingTypeId: string | null }>;

type ProductFormState = {
  mlItemId: string;
  sku: string;
  ncm: string;
  unitCostNf: number | null;
  purchaseIcmsPercent: number | null;
  hasIcmsSt: boolean;
  purchaseCostWithSt: number | null;
  ipiPercent: number | null;
  extraCosts: number | null;
  isMonophasic: boolean;
  isImported: boolean;
  saleIcmsPercent: number | null;
  pmaPrice: number | null;
  supplierId: string | null;
  /** "Não se aplica a este produto" no incentivo de ICMS do NCM. */
  icmsIncentiveExcluded: boolean;
};

function emptyForm(mlItemId = "", sku = ""): ProductFormState {
  return {
    mlItemId,
    sku,
    ncm: "",
    unitCostNf: null,
    purchaseIcmsPercent: null,
    hasIcmsSt: false,
    purchaseCostWithSt: null,
    ipiPercent: 0,
    extraCosts: 0,
    isMonophasic: false,
    isImported: false,
    saleIcmsPercent: null,
    pmaPrice: null,
    supplierId: null,
    icmsIncentiveExcluded: false,
  };
}

function formFromProduct(product: ProductView): ProductFormState {
  return {
    mlItemId: product.mlItemId,
    sku: product.sku ?? "",
    ncm: product.ncm ?? "",
    unitCostNf: product.unitCostNf,
    purchaseIcmsPercent: product.purchaseIcmsPercent,
    hasIcmsSt: product.hasIcmsSt,
    purchaseCostWithSt: product.purchaseCostWithSt,
    ipiPercent: product.ipiPercent,
    extraCosts: product.extraCosts,
    isMonophasic: product.isMonophasic,
    isImported: product.isImported,
    saleIcmsPercent: product.saleIcmsPercent,
    pmaPrice: product.pmaPrice,
    supplierId: product.supplierId,
    icmsIncentiveExcluded: product.icmsIncentiveExcluded,
  };
}

/** Bloco de um grupo do formulário: título discreto + régua, e uma grade de
 *  duas colunas para os campos. Sem isso o modal vira uma lista única de
 *  campos heterogêneos (identificação, custo, fiscal, regra comercial). */
function FormSection({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <Icon
          className="size-3.5 shrink-0 text-[var(--muted-foreground)]"
          aria-hidden
        />
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">
          {title}
        </h3>
        <span className="h-px flex-1 bg-[var(--border)]" aria-hidden />
      </div>
      {description ? (
        <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
          {description}
        </p>
      ) : null}
      {children ? (
        <div className="grid items-start gap-3 sm:grid-cols-2">{children}</div>
      ) : null}
    </section>
  );
}

function FormSwitchRow({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  className,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-full items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--muted)]/30 px-3.5 py-3",
        className,
      )}
    >
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <p className="text-sm font-medium text-[var(--foreground)]">{label}</p>
        {description ? (
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--muted-foreground)]">
            {description}
          </p>
        ) : null}
      </label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-label={label}
        className="mt-0.5 shrink-0"
      />
    </div>
  );
}

const SIMPLES_HIDDEN_FIELD_KEYS = [
  "purchaseIcmsPercent",
  "hasIcmsSt",
  "purchaseCostWithSt",
  "ipiPercent",
  "isMonophasic",
  "isImported",
  "saleIcmsPercent",
  "icmsIncentiveExcluded",
] as const;

function ProductFormModal({
  initial,
  title,
  taxRegime,
  createOptions,
  products,
  incentives,
  onIncentiveSaved,
  onIncentiveDeleted,
  onClose,
  onSaved,
  onLevelingSuggested,
}: {
  initial: ProductFormState;
  title: string;
  taxRegime: TaxRegime;
  /** Produtos da organização — acha os outros do mesmo NCM (incentivo de ICMS). */
  products: readonly IcmsIncentiveProductRef[];
  /** Incentivos de ICMS por NCM (null = ainda carregando). */
  incentives: IcmsIncentiveScreenData | null;
  onIncentiveSaved: (
    screen: IcmsIncentiveScreenData,
    exclusions: IcmsIncentiveExclusion[],
  ) => void;
  onIncentiveDeleted: (screen: IcmsIncentiveScreenData, ncm: string) => void;
  /** Opções de venda do produto: o cadastro vale para todas. */
  createOptions?: CreateOptions;
  onClose: () => void;
  onSaved: (product: ProductView) => void;
  onLevelingSuggested?: (suggestion: {
    sku: string;
    mlItemId: string;
    previousValues: DreProductCostLevelingFormValues;
    productCreatedAt: string;
  }) => void;
}) {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [fetchingSku, setFetchingSku] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(initial.mlItemId && initial.unitCostNf !== null);
  const isSimples = taxRegime === "SIMPLES";
  // Aviso de "NCM já tem incentivo" só faz sentido para quem acabou de
  // digitar o NCM: produto novo ou NCM trocado na edição.
  const ncmIsNew =
    !isEdit || normalizeNcm(form.ncm) !== normalizeNcm(initial.ncm);
  const suppliersResource = useApiResource<{ suppliers: SupplierRow[] }>(
    "/api/suppliers?active=true",
  );
  const supplierOptions = [
    { value: "", label: "Sem fornecedor" },
    ...(suppliersResource.data?.suppliers ?? []).map((s) => ({
      value: s.id,
      label: s.name,
    })),
  ];

  useEffect(() => {
    setForm(initial);
  }, [initial]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  /** Busca o SKU atual do anúncio e mostra no campo.
   *
   * No cadastro o produto ainda não existe, então é só leitura — o POST
   * rebusca o SKU ao salvar de qualquer forma. Na edição usa o endpoint de
   * sync, que persiste. */
  async function fetchSkuFromMl() {
    const mlItemId = form.mlItemId.trim();
    if (!mlItemId) return;
    setFetchingSku(true);
    setError(null);
    try {
      const res = isEdit
        ? await fetch(
            `/api/products/${encodeURIComponent(mlItemId)}/sync-sku`,
            {
              method: "POST",
            },
          )
        : await fetch(`/api/ml/items/${encodeURIComponent(mlItemId)}/sku`);
      if (!res.ok) {
        setError(
          await readApiError(
            res,
            isEdit ? "product_sku_sync_failed" : "ml_item_sku_failed",
          ),
        );
        return;
      }
      const json = (await res.json()) as {
        sku?: string | null;
        product?: ProductView;
      };
      const sku = isEdit ? (json.product?.sku ?? null) : (json.sku ?? null);
      if (!sku) {
        setError(
          "Este anúncio está sem SKU no Mercado Livre. Preencha o SKU no anúncio e busque de novo.",
        );
        return;
      }
      setForm((f) => ({ ...f, sku }));
      if (json.product) onSaved(json.product);
      toast.success(`SKU do anúncio: ${sku}`);
    } catch {
      setError("Falha de rede ao buscar o SKU do anúncio.");
    } finally {
      setFetchingSku(false);
    }
  }

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      const url = isEdit
        ? `/api/products/${encodeURIComponent(form.mlItemId)}`
        : "/api/products";
      const payload: Record<string, unknown> = { ...form };
      // `sku` é espelho do anúncio: escrito só pela criação e pelo sync, nunca
      // pelo formulário. O servidor já o ignora nas duas rotas.
      delete payload.sku;
      if (isSimples) {
        for (const key of SIMPLES_HIDDEN_FIELD_KEYS) delete payload[key];
      }
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setError(
          await readApiError(
            res,
            isEdit ? "product_update_failed" : "product_create_failed",
          ),
        );
        return;
      }
      const json = (await res.json()) as {
        product: ProductView;
        levelingSuggestion?: {
          previousValues: DreProductCostLevelingFormValues;
          productCreatedAt: string;
        } | null;
      };
      if (isEdit && json.levelingSuggestion) {
        onLevelingSuggested?.({
          sku: form.sku,
          mlItemId: form.mlItemId,
          previousValues: json.levelingSuggestion.previousValues,
          productCreatedAt: json.levelingSuggestion.productCreatedAt,
        });
      }
      onSaved(json.product);
      onClose();
      toast.success(isEdit ? "Produto atualizado." : "Produto cadastrado.");
    } catch {
      setError("Falha de rede. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  const previewBaseLabel = form.hasIcmsSt
    ? "Custo de compra com ICMS-ST"
    : "Custo unitário NF";
  const pricingCostPreview = computeEffectivePricingCost({
    unitCostNf: form.unitCostNf ?? Number.NaN,
    purchaseIcmsPercent: form.purchaseIcmsPercent ?? 0,
    hasIcmsSt: form.hasIcmsSt,
    purchaseCostWithSt: form.purchaseCostWithSt,
    ipiPercent: form.ipiPercent ?? 0,
    isMonophasic: form.isMonophasic,
    pisCofinsPercent: 0,
  });

  /** Mesma conta que a coluna "Custo" da tabela mostra depois de salvar —
   *  ver aqui evita o vaivém de salvar só para conferir o efeito do IPI/ST. */
  const pricingCostPreviewBlock = (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-dashed border-[var(--border)] px-3.5 py-3 sm:col-span-2">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">
          Custo de precificação
        </p>
        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
          {previewBaseLabel}
          {isSimples
            ? ""
            : ` + IPI ${formatFinancialPercent(form.ipiPercent ?? 0)}`}
        </p>
      </div>
      <p className="text-lg font-semibold tabular-nums text-[var(--foreground)]">
        {pricingCostPreview === null
          ? "—"
          : formatFinancialMoney(pricingCostPreview)}
      </p>
    </div>
  );

  return (
    <Sheet
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <SheetContent className="sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            {isEdit
              ? "Custos de compra, marcadores fiscais e o piso de preço deste anúncio."
              : "Vincule um anúncio do Mercado Livre e informe o custo de compra."}
          </SheetDescription>
        </SheetHeader>
        <SheetBody className="space-y-6">
          {/* Topo do corpo, não o rodapé: o formulário é longo e rola, e um
              aviso no fim ficaria fora da vista justamente quando aparece. */}
          {error ? (
            <UserFeedback onDismiss={() => setError(null)}>
              {error}
            </UserFeedback>
          ) : null}

          <FormSection icon={Barcode} title="Identificação">
            <div className="space-y-1.5">
              <FormInput
                label="ID do anúncio (MLB...)"
                value={form.mlItemId}
                disabled={isEdit}
                placeholder="MLB1234567890"
                onChange={(e) =>
                  setForm((f) => ({ ...f, mlItemId: e.target.value.trim() }))
                }
              />
              {!isEdit && createOptions && createOptions.length > 1 ? (
                <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
                  Este produto tem {createOptions.length} opções de venda (
                  {listingOptionsSummary(createOptions)}). O cadastro vale para todas.
                </p>
              ) : !isEdit ? (
                <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
                  O custo é vinculado a este produto. Se ele tiver outras opções de venda
                  (Clássico, Premium…), o cadastro vale para todas.
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <div className="flex items-end gap-2">
                <FormInput
                  label="SKU"
                  value={form.sku}
                  disabled
                  placeholder={form.sku ? undefined : "Busque o SKU do anúncio"}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  disabled={!form.mlItemId.trim() || fetchingSku}
                  aria-label="Buscar SKU do anúncio"
                  title="Buscar SKU do anúncio no Mercado Livre"
                  onClick={() => void fetchSkuFromMl()}
                >
                  <RefreshCw
                    className={cn("size-4", fetchingSku && "animate-spin")}
                    aria-hidden
                  />
                </Button>
              </div>
              <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
                Espelho do Mercado Livre, use o botão para buscar o SKU atual
                {isEdit ? " e atualizar o cadastro." : "."}
              </p>
            </div>
            <FormInput
              label="NCM"
              value={form.ncm}
              placeholder="0000.00.00"
              onChange={(e) => {
                const ncm = e.target.value;
                setForm((f) => ({
                  ...f,
                  ncm,
                  // "Não se aplica" é do incentivo do NCM gravado: noutro NCM
                  // começa valendo; voltando ao NCM gravado, volta o que era.
                  icmsIncentiveExcluded:
                    normalizeNcm(ncm) === normalizeNcm(initial.ncm)
                      ? initial.icmsIncentiveExcluded
                      : false,
                }));
              }}
            />
            <Combobox
              id="supplier"
              label="Fornecedor"
              value={form.supplierId ?? ""}
              onValueChange={(value) =>
                setForm((f) => ({ ...f, supplierId: value || null }))
              }
              options={supplierOptions}
              loading={suppliersResource.loading}
              loadingMessage="Carregando fornecedores…"
              searchPlaceholder="Buscar fornecedor…"
              emptyMessage="Nenhum fornecedor com esse nome."
            />
            {!isSimples && ncmIsNew ? (
              <IcmsIncentiveNcmNotice
                ncm={form.ncm}
                mlItemId={form.mlItemId}
                excluded={form.icmsIncentiveExcluded}
                onExcludedChange={(excluded) =>
                  setForm((f) => ({ ...f, icmsIncentiveExcluded: excluded }))
                }
                products={products}
                screen={incentives}
              />
            ) : null}
          </FormSection>

          <FormSection icon={Coins} title="Custos de compra">
            <MaskedMoneyField
              id="unit-cost-nf"
              label="Custo unitário NF"
              value={form.unitCostNf}
              onValueChange={(v) => setForm((f) => ({ ...f, unitCostNf: v }))}
            />
            <MaskedMoneyField
              id="extra-costs"
              label="Custos extras"
              value={form.extraCosts}
              onValueChange={(v) => setForm((f) => ({ ...f, extraCosts: v }))}
            />
            {isSimples ? null : (
              <>
                <MaskedPercentField
                  id="purchase-icms"
                  label="ICMS da compra"
                  value={form.purchaseIcmsPercent}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, purchaseIcmsPercent: v }))
                  }
                  hint={
                    form.hasIcmsSt
                      ? "Com ICMS-ST, só vira crédito nas vendas interestaduais em que o ST for recuperável (config. tributária)."
                      : "Use o % efetivo da nota: ICMS destacado ÷ valor do produto (em nota com redução de base, não a alíquota cheia)."
                  }
                />
                <MaskedPercentField
                  id="ipi"
                  label="IPI"
                  value={form.ipiPercent}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, ipiPercent: v }))
                  }
                />
                {/* Switch e campo dependente no mesmo cartão: ligar o ST não
                    reflui a grade nem empurra o IPI para outra linha. */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)]/30 sm:col-span-2">
                  <FormSwitchRow
                    id="has-icms-st"
                    label="ICMS-ST"
                    description="Substituição tributária na compra."
                    checked={form.hasIcmsSt}
                    onCheckedChange={(checked) =>
                      setForm((f) => ({ ...f, hasIcmsSt: checked }))
                    }
                    className="border-0 bg-transparent"
                  />
                  {form.hasIcmsSt ? (
                    <div className="border-t border-[var(--border)] px-3.5 py-3">
                      <MaskedMoneyField
                        id="purchase-cost-st"
                        label="Custo de compra somado ICMS-ST"
                        value={form.purchaseCostWithSt}
                        onValueChange={(v) =>
                          setForm((f) => ({ ...f, purchaseCostWithSt: v }))
                        }
                        hint="Substitui o custo unitário NF como base do custo de precificação."
                      />
                    </div>
                  ) : null}
                </div>
              </>
            )}
            {pricingCostPreviewBlock}
          </FormSection>

          {isSimples ? (
            <FormSection
              icon={Landmark}
              title="Classificação fiscal"
              description="Campos de Lucro Real (ICMS compra/venda, ICMS-ST, IPI, monofásico, importado) não se aplicam ao Simples Nacional e ficam ocultos. Se este produto já teve esses dados cadastrados antes (ex.: empresa migrou de Lucro Real), eles continuam salvos e voltam a aparecer se o regime mudar de novo."
            />
          ) : (
            <FormSection icon={Landmark} title="Classificação fiscal">
              <FormSwitchRow
                id="is-monophasic"
                label="Monofásico"
                description="Sem PIS/COFINS no crédito de compra nem na precificação."
                checked={form.isMonophasic}
                onCheckedChange={(checked) =>
                  setForm((f) => ({ ...f, isMonophasic: checked }))
                }
              />
              <FormSwitchRow
                id="is-imported"
                label="Produto importado"
                description="ICMS interestadual de 4% na venda (Res. Senado 13/2012)."
                checked={form.isImported}
                onCheckedChange={(checked) =>
                  setForm((f) => ({ ...f, isImported: checked }))
                }
              />
              <IcmsIncentiveCard
                ncm={form.ncm}
                mlItemId={form.mlItemId}
                excluded={form.icmsIncentiveExcluded}
                onExcludedChange={(excluded) =>
                  setForm((f) => ({ ...f, icmsIncentiveExcluded: excluded }))
                }
                purchaseIcmsPercent={form.purchaseIcmsPercent}
                hasIcmsSt={form.hasIcmsSt}
                products={products}
                screen={incentives}
                onSaved={onIncentiveSaved}
                onDeleted={onIncentiveDeleted}
              />
              {/* "Imposto venda ICMS" (`saleIcmsPercent`) saiu da tela: só
                  alimentava `computePricingTaxPercent`, cujo resultado não é
                  lido por ninguém — DRE, kits, Lucratividade e Meus Produtos
                  tiram o imposto do relatório tributário, e o cálculo de
                  ICMS/DIFAL usa a tabela por UF de propósito (ver
                  `icms-difal.ts`). O campo continua no banco e no payload
                  (default 0) porque `repair-snapshot-apuracao` usa a
                  presença dele para detectar snapshot antigo. */}
            </FormSection>
          )}

          <FormSection
            icon={Tag}
            title="Regra comercial"
            description="Não entra no custo do produto: é o piso de preço usado nos alertas do painel e na Lucratividade."
          >
            <MaskedMoneyField
              id="pma-price"
              label="PMA — preço mínimo anunciável"
              value={form.pmaPrice}
              onValueChange={(v) => setForm((f) => ({ ...f, pmaPrice: v }))}
            />
          </FormSection>
        </SheetBody>
        <SheetFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" disabled={saving} onClick={() => void submit()}>
            {saving ? "Salvando…" : "Salvar"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Erro de ação vira toast.
 *
 * O gatilho costuma ser um botão dentro de uma linha da tabela, que pode
 * estar bem abaixo da dobra — um aviso inline no topo da página passaria
 * despercebido justamente quando mais importa (ex.: a explicação de por que
 * um produto não pode ser removido). Duração folgada porque essas mensagens
 * são longas; o `closeButton` do Toaster permite dispensar antes.
 *
 * Erro de *carregamento* não usa isto: ali a página fica sem conteúdo, e um
 * toast que some deixaria a tela vazia sem explicação nenhuma.
 */
function toastError(message: string) {
  toast.error(message, { duration: 8000 });
}

export function ProductsClient({
  initialSituation,
}: {
  /** Situação vinda de `?situacao=` (o link do Início abre já filtrado). */
  initialSituation: ProductSituation;
}) {
  const [data, setData] = useState<ProductsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<
    | { mode: "create"; form: ProductFormState; options?: CreateOptions }
    | { mode: "edit"; form: ProductFormState }
    | null
  >(null);
  const [pendingOptionRemoval, setPendingOptionRemoval] = useState<{
    product: ProductView;
    option: ListingOptionChip;
  } | null>(null);
  const [removingOptionId, setRemovingOptionId] = useState<string | null>(null);
  const [confirmRemovePending, setConfirmRemovePending] = useState(false);
  const [removingPending, setRemovingPending] = useState(false);
  const [importing, setImporting] = useState(false);
  const [syncingSkuId, setSyncingSkuId] = useState<string | null>(null);
  const [syncingAllSkus, setSyncingAllSkus] = useState(false);
  const [confirmSyncAll, setConfirmSyncAll] = useState(false);
  const [kitsModalOpen, setKitsModalOpen] = useState(false);
  const [importAllOpen, setImportAllOpen] = useState(false);
  const [pendingDeactivate, setPendingDeactivate] =
    useState<ProductView | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ProductView | null>(null);
  const [levelingSuggestion, setLevelingSuggestion] = useState<{
    sku: string;
    mlItemId: string;
    previousValues: DreProductCostLevelingFormValues;
    productCreatedAt: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/products");
      if (!res.ok) {
        setError(await readApiError(res, "products_load_failed"));
        return;
      }
      const json = (await res.json()) as ProductsResponse;
      setData(json);
    } catch {
      setError("Falha de rede ao carregar produtos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Incentivos de ICMS por NCM: o formulário avisa quando o NCM digitado já
  // tem incentivo e a tabela mostra o selo. Falha aqui não bloqueia a página.
  const [incentives, setIncentives] = useState<IcmsIncentiveScreenData | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/tax-incentives");
        if (!res.ok) return;
        const json = (await res.json()) as IcmsIncentiveScreenData;
        if (!cancelled) setIncentives(json);
      } catch {
        // Sem incentivos carregados: o switch fica desabilitado.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const applyIncentiveExclusions = useCallback(
    (exclusions: ReadonlyMap<string, boolean>) => {
      if (exclusions.size === 0) return;
      setData((prev) =>
        prev
          ? {
              ...prev,
              products: prev.products.map((p) =>
                exclusions.has(p.mlItemId)
                  ? { ...p, icmsIncentiveExcluded: exclusions.get(p.mlItemId) ?? false }
                  : p,
              ),
            }
          : prev,
      );
    },
    [],
  );

  const onIncentiveSaved = useCallback(
    (screen: IcmsIncentiveScreenData, exclusions: IcmsIncentiveExclusion[]) => {
      setIncentives(screen);
      applyIncentiveExclusions(new Map(exclusions.map((e) => [e.mlItemId, e.excluded])));
    },
    [applyIncentiveExclusions],
  );

  const onIncentiveDeleted = useCallback(
    (screen: IcmsIncentiveScreenData, ncm: string) => {
      setIncentives(screen);
      const ids = (data?.products ?? [])
        .filter((p) => normalizeNcm(p.ncm) === ncm)
        .map((p) => [p.mlItemId, false] as const);
      applyIncentiveExclusions(new Map(ids));
    },
    [applyIncentiveExclusions, data?.products],
  );

  const incentiveByNcm = useMemo(
    () => new Map((incentives?.rules ?? []).map((rule) => [rule.ncm, rule])),
    [incentives],
  );

  const incentiveNcms = useMemo(
    () => new Set((incentives?.rules ?? []).map((rule) => rule.ncm)),
    [incentives],
  );

  const products = useMemo(() => data?.products ?? [], [data?.products]);
  const isSimples = data?.taxRegime === "SIMPLES";
  const list = useProductListFilters({
    products,
    initialSituation,
    showTaxGap: !isSimples,
    incentiveNcms,
  });

  const {
    sort: productsSort,
    sortedRows: visibleProducts,
    onSortChange: onProductsSortChange,
  } = useTableSort<ProductView, ProductSortKey>(
    list.filtered,
    (product, key) => {
      switch (key) {
        case "sku":
          return product.sku ?? product.mlItemId;
        case "supplier":
          return product.supplierName;
        case "ncm":
          return product.ncm ?? "";
        case "pricingCost":
          return product.pricingCost ?? Number.NEGATIVE_INFINITY;
        case "taxPercent":
          return product.taxPercent ?? Number.NEGATIVE_INFINITY;
        case "pmaPrice":
          return product.pmaPrice ?? Number.NEGATIVE_INFINITY;
        default:
          return "";
      }
    },
    { key: "sku", direction: "asc" },
  );

  async function importSkus() {
    setImporting(true);
    try {
      const res = await fetch("/api/products/suggestions");
      if (!res.ok) {
        toastError(await readApiError(res, "products_suggestions_failed"));
        return;
      }
      const json = (await res.json()) as {
        suggestions: { mlItemId: string; sku: string | null; options?: CreateOptions }[];
      };
      if (json.suggestions.length === 0) {
        // Não é falha: é resposta válida a "importar anúncio".
        toast.info("Nenhum anúncio novo encontrado.");
        return;
      }
      const first = json.suggestions[0];
      setModal({
        mode: "create",
        form: emptyForm(first.mlItemId, first.sku ?? ""),
        options: first.options,
      });
    } catch {
      toastError("Falha de rede ao importar anúncios.");
    } finally {
      setImporting(false);
    }
  }

  /** Insere/atualiza 1 produto localmente a partir da resposta da própria
   * mutation (POST/PATCH já devolvem o `ProductView` completo) — evita
   * refazer `GET /api/products`, que recalcula imposto/imagem/tax de
   * TODOS os produtos por causa de 1 alteração. */
  function upsertProductLocally(product: ProductView) {
    setData((prev) => {
      if (!prev) return prev;
      const exists = prev.products.some((p) => p.mlItemId === product.mlItemId);
      const products = exists
        ? prev.products.map((p) =>
            p.mlItemId === product.mlItemId
              ? {
                  ...product,
                  // Criar/editar não devolvem título nem opções de venda.
                  title: product.title ?? p.title,
                  options: product.options ?? p.options,
                }
              : p,
          )
        : [...prev.products, product];
      return { ...prev, products };
    });
  }

  async function syncAllSkus() {
    setConfirmSyncAll(false);
    setSyncingAllSkus(true);
    try {
      const res = await fetch("/api/products/sync-skus", { method: "POST" });
      if (!res.ok) {
        toastError(await readApiError(res, "products_sku_sync_failed"));
        return;
      }
      const json = (await res.json()) as {
        total: number;
        updated: number;
        unchanged: number;
        withoutSku: number;
        notFound: number;
        skippedDuplicate: number;
        failedBatches: number;
      };

      const parts = [
        `${json.updated} ${json.updated === 1 ? "SKU atualizado" : "SKUs atualizados"}`,
        `${json.unchanged} sem mudança`,
      ];
      if (json.withoutSku > 0)
        parts.push(`${json.withoutSku} sem SKU no anúncio`);
      if (json.notFound > 0) {
        parts.push(`${json.notFound} não encontrado(s) no Mercado Livre`);
      }
      if (json.skippedDuplicate > 0) {
        parts.push(
          `${json.skippedDuplicate} pulado(s) porque o SKU do anúncio já pertence a outro produto`,
        );
      }
      if (json.failedBatches > 0) {
        parts.push(
          `${json.failedBatches} lote(s) falharam — rode de novo para completar`,
        );
      }
      const summary = `${parts.join(", ")}.`;

      // Pulo por duplicata ou lote falho pede ação sua, então não pode passar
      // como sucesso comum.
      if (json.skippedDuplicate > 0 || json.failedBatches > 0) {
        toast.warning(summary, { duration: 12000 });
      } else {
        toast.success(summary);
      }
      if (json.updated > 0) await load();
    } catch {
      toastError("Falha de rede ao sincronizar os SKUs.");
    } finally {
      setSyncingAllSkus(false);
    }
  }

  async function syncProductSku(mlItemId: string) {
    setSyncingSkuId(mlItemId);
    try {
      const res = await fetch(
        `/api/products/${encodeURIComponent(mlItemId)}/sync-sku`,
        { method: "POST" },
      );
      if (!res.ok) {
        toastError(await readApiError(res, "product_sku_sync_failed"));
        return;
      }
      const json = (await res.json()) as {
        product: ProductView;
        changed: boolean;
        withoutSku: boolean;
      };
      upsertProductLocally(json.product);
      if (json.changed) {
        toast.success(`SKU atualizado para ${json.product.sku}.`);
      } else if (json.withoutSku) {
        toast.info("Este anúncio está sem SKU no Mercado Livre.");
      } else {
        toast.success("SKU já estava em dia.");
      }
    } catch {
      toastError("Falha de rede ao sincronizar o SKU.");
    } finally {
      setSyncingSkuId(null);
    }
  }

  async function setProductActive(mlItemId: string, active: boolean) {
    const result = await requestProductActive(mlItemId, active);
    if (!result.ok) {
      toastError(result.message);
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            products: prev.products.map((p) =>
              p.mlItemId === mlItemId ? { ...p, active: result.active } : p,
            ),
          }
        : prev,
    );
    toast.success(active ? "Produto ativado." : "Produto desativado.");
  }

  function onToggleActive(mlItemId: string, nextActive: boolean) {
    if (!nextActive) {
      const product = products.find((p) => p.mlItemId === mlItemId);
      setPendingDeactivate(product ?? null);
      return;
    }
    void setProductActive(mlItemId, true);
  }

  async function confirmDeactivate() {
    if (!pendingDeactivate) return;
    setDeactivating(true);
    await setProductActive(pendingDeactivate.mlItemId, false);
    setDeactivating(false);
    setPendingDeactivate(null);
  }

  async function confirmRemoveOption() {
    if (!pendingOptionRemoval) return;
    const { option } = pendingOptionRemoval;
    setPendingOptionRemoval(null);
    setRemovingOptionId(option.mlItemId);
    try {
      const res = await fetch(
        `/api/products/${encodeURIComponent(option.mlItemId)}/remove-option`,
        { method: "POST" },
      );
      if (!res.ok) {
        toastError(await readApiError(res, "product_option_remove_failed"));
        return;
      }
      toast.success("Cadastro da opção removido. O produto continua cadastrado no principal.");
      await load();
    } catch {
      toastError("Falha de rede ao remover o cadastro da opção.");
    } finally {
      setRemovingOptionId(null);
    }
  }

  async function removePendingOptions() {
    setConfirmRemovePending(false);
    setRemovingPending(true);
    try {
      const res = await fetch("/api/products/remove-pending-options", { method: "POST" });
      if (!res.ok) {
        toastError(await readApiError(res, "product_option_remove_failed"));
        return;
      }
      const json = (await res.json()) as { removed: number };
      toast.success(
        `${json.removed} ${json.removed === 1 ? "cadastro de opção removido" : "cadastros de opção removidos"}. Os produtos continuam cadastrados no principal.`,
      );
      await load();
    } catch {
      toastError("Falha de rede ao remover os cadastros das opções.");
    } finally {
      setRemovingPending(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const { mlItemId } = pendingDelete;
    setPendingDelete(null);
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(mlItemId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toastError(await readApiError(res, "product_delete_failed"));
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              products: prev.products.filter((p) => p.mlItemId !== mlItemId),
            }
          : prev,
      );
      toast.success("Produto removido.");
    } catch {
      toastError("Falha de rede ao remover produto.");
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Package}
        title="Meus produtos"
        subtitle="Custo e dados fiscais de cada produto. A Lucratividade usa estes números."
        actions={
          <ProductsHeaderActions
            loading={loading}
            importing={importing}
            syncingAllSkus={syncingAllSkus}
            onOpenKits={() => setKitsModalOpen(true)}
            onImportNext={() => void importSkus()}
            onImportAll={() => setImportAllOpen(true)}
            onSyncAllSkus={() => setConfirmSyncAll(true)}
            onNewProduct={() => setModal({ mode: "create", form: emptyForm() })}
          />
        }
      />

      {/* No Simples é a linha da alíquota da empresa (a de PIS/COFINS do
          Lucro Real fica em Config. tributária); no Lucro Real, de onde vem
          a coluna Imposto. */}
      <ProductsTaxNote data={data} />

      <KitsModal open={kitsModalOpen} onClose={() => setKitsModalOpen(false)} />

      <ImportAllProductsModal
        open={importAllOpen}
        onClose={() => setImportAllOpen(false)}
        onImported={() => void load()}
      />

      {(data?.pendingDuplicateOptionCount ?? 0) > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--muted)]/30 px-3 py-2.5 text-sm text-[var(--muted-foreground)]">
          <p className="flex min-w-0 items-start gap-2">
            <Info className="mt-0.5 size-4 shrink-0 opacity-70" aria-hidden />
            <span>
              {data?.pendingDuplicateOptionCount}{" "}
              {data?.pendingDuplicateOptionCount === 1
                ? "opção de venda foi cadastrada como produto à parte"
                : "opções de venda foram cadastradas como produto à parte"}{" "}
              (custo pendente). O cadastro do produto principal já vale para elas: esses
              cadastros não entram em nenhum cálculo e aparecem como &quot;cadastro
              duplicado&quot; dentro do produto.
            </span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={removingPending}
            onClick={() => setConfirmRemovePending(true)}
          >
            {removingPending
              ? "Removendo…"
              : `Remover ${data?.pendingDuplicateOptionCount === 1 ? "o cadastro duplicado" : `os ${data?.pendingDuplicateOptionCount} cadastros duplicados`}`}
          </Button>
        </div>
      ) : null}

      {/* Só falha de carregamento: sem dados na tela, o aviso precisa ficar
          fixo. Erros de ação vão por toast (ver `toastError`). */}
      {error ? <UserFeedback>{error}</UserFeedback> : null}

      <div className="space-y-3">
        <ProductsToolbar list={list} showFiscal={!isSimples} />

        <ProductsTable
          loading={loading}
          products={visibleProducts}
          emptyMessage={list.emptyMessage}
          onClearFilters={list.isFiltering ? list.clear : undefined}
          sort={productsSort}
          onSortChange={onProductsSortChange}
          formatPricingCostExplainer={formatPricingCostExplainer}
          onSyncSku={(mlItemId) => void syncProductSku(mlItemId)}
          syncingSkuId={syncingSkuId}
          showFiscalFlags={!isSimples}
          incentiveByNcm={incentiveByNcm}
          taxPercentExplainer={(product) =>
            isSimples ? SIMPLES_TAX_EXPLAINER : productTaxExplainer(product)
          }
          onEdit={(product) =>
            setModal({ mode: "edit", form: formFromProduct(product) })
          }
          onDelete={(mlItemId) =>
            setPendingDelete(products.find((p) => p.mlItemId === mlItemId) ?? null)
          }
          onToggleActive={onToggleActive}
          onRemoveDuplicateOption={(product, option) =>
            setPendingOptionRemoval({ product, option })
          }
          removingOptionId={removingOptionId}
        />
      </div>

      {modal ? (
        <ProductFormModal
          initial={modal.form}
          createOptions={modal.mode === "create" ? modal.options : undefined}
          title={
            modal.mode === "create"
              ? "Novo produto"
              : `Editar ${modal.form.sku || modal.form.mlItemId}`
          }
          taxRegime={data?.taxRegime ?? "LUCRO_REAL"}
          products={data?.products ?? []}
          incentives={incentives}
          onIncentiveSaved={onIncentiveSaved}
          onIncentiveDeleted={onIncentiveDeleted}
          onClose={() => setModal(null)}
          onSaved={upsertProductLocally}
          onLevelingSuggested={setLevelingSuggestion}
        />
      ) : null}

      {levelingSuggestion ? (
        <ProductLevelingSuggestionSheet
          sku={levelingSuggestion.sku}
          mlItemId={levelingSuggestion.mlItemId}
          previousValues={levelingSuggestion.previousValues}
          productCreatedAt={levelingSuggestion.productCreatedAt}
          onClose={() => setLevelingSuggestion(null)}
        />
      ) : null}

      <DeactivateProductDialog
        product={
          pendingDeactivate
            ? {
                mlItemId: pendingDeactivate.mlItemId,
                label: pendingDeactivate.sku ?? pendingDeactivate.mlItemId,
              }
            : null
        }
        pending={deactivating}
        onConfirm={() => void confirmDeactivate()}
        onCancel={() => setPendingDeactivate(null)}
      />

      <AlertDialog
        open={pendingDelete != null}
        onOpenChange={(next) => !next && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover cadastro?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete
                ? `"${pendingDelete.sku ?? pendingDelete.mlItemId}" sai de Meus Produtos permanentemente. O anúncio no Mercado Livre não é afetado. Se você apenas parou de vender, prefira desativar — o cadastro some das telas operacionais e o histórico de custo continua valendo nos relatórios.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void confirmDelete()}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingOptionRemoval != null}
        onOpenChange={(next) => !next && setPendingOptionRemoval(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover o cadastro desta opção?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingOptionRemoval
                ? `O anúncio ${pendingOptionRemoval.option.mlItemId} continua no Mercado Livre e continua agrupado no produto "${pendingOptionRemoval.product.sku ?? pendingOptionRemoval.product.mlItemId}" (${pendingOptionRemoval.product.mlItemId}), que já tem o cadastro que vale para todas as opções. Sai só o cadastro duplicado; kits, nivelamentos e fornecedor que apontavam para a opção passam para o principal.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmRemoveOption()}>
              Remover cadastro da opção
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={confirmRemovePending}
        onOpenChange={(next) => !next && setConfirmRemovePending(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover os cadastros duplicados pendentes?</AlertDialogTitle>
            <AlertDialogDescription>
              {`Saem ${data?.pendingDuplicateOptionCount ?? 0} cadastros de opção de venda que ainda estão com custo pendente (R$ 0,00). Os anúncios continuam no Mercado Livre e agrupados nos produtos principais, que mantêm o cadastro. Cadastros de opção com custo preenchido não entram nesta remoção.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void removePendingOptions()}>
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={confirmSyncAll}
        onOpenChange={(next) => !next && setConfirmSyncAll(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Sincronizar SKUs de todos os produtos?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {`Vamos ler os ${products.length} anúncios no Mercado Livre e regravar o SKU dos que mudaram. Custo, imposto e nivelamentos do DRE não são alterados. Produtos cujo SKU colidiria com outro produto são pulados e aparecem no resumo. Pode levar alguns minutos.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void syncAllSkus()}>
              Sincronizar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
