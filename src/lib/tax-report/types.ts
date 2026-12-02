import type { IcmsIncentivoVenda } from "@/lib/tax-incentives/types";
import type { TaxReportStaleness } from "@/lib/tax-report/snapshot/tax-report-staleness";

export type BuyerDocumentType = "CPF" | "CNPJ" | "UNKNOWN";

export type TaxpayerSource =
  | "ml_taxpayer_type"
  | "external_api"
  | "stub_fallback"
  | "manual_override";

export type TransacaoVenda = {
  transactionKey: string;
  orderId: string;
  orderDate: string;
  sku: string;
  itemId: string;
  quantidade: number;
  receitaBruta: number;
  ufDestino: string | null;
  tipoDocumento: BuyerDocumentType;
  documento: string | null;
  contribuinteIcms: boolean | null;
  contribuinteSource: TaxpayerSource | null;
  dadosFiscaisIndisponiveis: boolean;
  custoAquisicaoUnitario: number | null;
  /** Custo unitário na NF de entrada — base para créditos fiscais. */
  unitCostNf: number | null;
  purchaseIcmsPercent: number;
  hasIcmsSt: boolean;
  /** Custo total de aquisição incluindo ICMS-ST repassado. */
  purchaseCostWithSt?: number | null;
  /** % ICMS na venda (cadastro) — usado apenas em precificação, não no cálculo tributário. */
  saleIcmsPercent: number;
  extraCostsUnitario: number;
  mercadoriaImportada: boolean;
  isMonophasic: boolean;
  /** Tarifa de venda cobrada pelo Mercado Livre (sale_fee do item na venda) — base para crédito de 9,25%. */
  saleFee: number;
  /** Frete pago pela empresa nesta venda, rateado do custo total do pedido por receita da linha — base para crédito de 9,25%. */
  freightCost: number;
  /** % de IPI cadastrado no produto — apenas exibição, não entra no cálculo tributário. */
  ipiPercent: number;
  /**
   * De onde vieram custo e créditos da compra: `nivelamento` quando um
   * nivelamento do DRE cobre o dia da venda (histórico do cadastro naquele
   * período); senão o cadastro atual. Ausente em relatórios antigos.
   */
  custoFonte?: "cadastro" | "nivelamento";
  /**
   * Incentivo fiscal de ICMS do NCM do produto que vale no dia da venda
   * (`IcmsIncentive`). Só a venda interna usa — o % substitui a alíquota da
   * tabela da UF. Ausente em relatórios antigos.
   */
  incentivoIcms?: IcmsIncentivoVenda | null;
};

export type ManualFiscalOverride = {
  ufDestino: string;
  contribuinteIcms: boolean;
  tipoDocumento?: BuyerDocumentType;
};

export type PisCofinsBreakdown = {
  baseDebito: number;
  baseCredito: number;
  pisDebito: number;
  cofinsDebito: number;
  debitoTotal: number;
  pisCredito: number;
  cofinsCredito: number;
  creditoTotal: number;
  liquido: number;
  icmsExcluidoDaBase: number;
  excludedIcmsFromBase: boolean;
  pisRatePercent: number;
  cofinsRatePercent: number;
};

export type IcmsCreditoCompraBreakdown = {
  baseUnitaria: number;
  aliquotaPercent: number;
  /** Soma do crédito de ICMS na entrada (sem ST) + ICMS-ST recuperável (venda interestadual). */
  creditoTotal: number;
  /**
   * ICMS-ST recuperável estimado: quando um produto comprado com ST é vendido
   * para outro estado, o fato gerador presumido (venda dentro da UF de origem)
   * não se confirma — o ICMS-ST pago na entrada é, em tese, recuperável
   * (Tema 201/STF, Convênio ICMS 142/2018). Ausente em snapshots antigos.
   */
  stRecuperavelTotal?: number;
};

export type IcmsDifalBreakdown = {
  ufOrigem: string;
  ufDestino: string;
  aliquotaInterestadual: number;
  aliquotaInternaTotal: number;
  icmsInterestadual: number;
  difal: number;
  icmsTotal: number;
  isContribuinte: boolean;
  isOperacaoInterna: boolean;
  /** Alíquota efetiva na saída (operação interna). */
  aliquotaSaidaEfetiva?: number;
  /** Indica ST na compra (operação interna). */
  icmsStNaCompra?: boolean;
  /**
   * Incentivo de ICMS do NCM na venda interna: `aplicado` = a alíquota de
   * saída veio dele; `false` quando o incentivo é só para contribuinte e o
   * comprador não é. Ausente sem incentivo (ou em venda interestadual).
   */
  incentivoIcms?: IcmsIncentivoVenda & { aplicado: boolean };
  /**
   * A empresa não recolhe o DIFAL desta UF (configuração): o DIFAL fica
   * calculado em `difal`, mas fora do imposto (`icmsDevido`). Continua na
   * exclusão da base do PIS/COFINS (`icmsDestacadoParaBase`).
   */
  difalNaoRecolhido?: boolean;
};

export type CreditoOutrasDespesasBreakdown = {
  meliFee: {
    base: number;
    aliquotaPercent: number;
    credito: number;
  };
  ads: {
    base: number;
    aliquotaPercent: number;
    credito: number;
    gastoAdsMesItem: number;
    receitaMesItem: number;
  };
  frete: {
    base: number;
    aliquotaPercent: number;
    credito: number;
  };
  custosFixos: {
    base: number;
    aliquotaPercent: number;
    credito: number;
    /** Total do mês já rateado por dias corridos (se mês em andamento) — informativo. */
    custosFixosMesTotal: number;
    /** Receita total do mês usada como denominador do rateio — informativo. */
    receitaMesTotal: number;
  };
  creditoTotal: number;
};

export type CbsIbsInformativo = {
  year: number;
  cbs: number | null;
  ibsEstadual: number | null;
  ibsMunicipal: number | null;
  valorCbs: number | null;
  valorIbs: number | null;
  notes: string | null;
};

export type DetalhamentoTributario = {
  transacao: TransacaoVenda;
  pisCofins: PisCofinsBreakdown | null;
  icmsDifal: IcmsDifalBreakdown | null;
  icmsCreditoCompra: IcmsCreditoCompraBreakdown | null;
  creditoOutrasDespesas: CreditoOutrasDespesasBreakdown | null;
  cbsIbs: CbsIbsInformativo | null;
  /** PIS/COFINS líquido + ICMS total (imposto operacional). */
  impostoTotal: number;
  margemOperacionalEstimada: number;
  /** @deprecated Snapshots antigos — use margemOperacionalEstimada */
  margemLiquidaEstimada?: number;
  /** @deprecated Snapshots antigos — removido do cálculo */
  irpjCsll?: unknown;
  incluidoNaApuracao: boolean;
  memoriaCalculo: string[];
};

export type SkuAggregation = {
  sku: string;
  /** Identidade real da linha (mlItemId do anúncio de origem) — chave de agrupamento/lookup a partir daqui, `sku` é só exibição. Ausente só em snapshots antigos (gerados antes desta identidade existir). */
  mlItemId?: string;
  quantidadeVendas: number;
  unidadesVendidas: number;
  receitaTotal: number;
  impostoTotal: number;
  impostoMedioPorVenda: number;
  impostoMedioPercentual: number;
  /** PIS/COFINS + ICMS (sem IRPJ/CSLL). Ausente em snapshots antigos — calculado na leitura. */
  impostoOperacionalTotal?: number;
  impostoOperacionalMedioPorVenda?: number;
  impostoOperacionalMedioPercentual?: number;
  /** Crédito PIS/COFINS 9,25% total (Meli + ADS + Frete + Custos fixos) atribuído a este SKU no mês. */
  creditoOutrasDespesasTotal?: number;
  /** Fatia do crédito de custos fixos (aluguel etc.) atribuída a este SKU no mês. */
  creditoCustosFixosTotal?: number;
  /** SKUs antigos/alternativos unificados nesta linha. */
  skuAliases?: string[];
  transacoes: DetalhamentoTributario[];
};

export type ApuracaoImpostoLinha = {
  debito: number;
  credito: number;
  liquido: number;
};

export type ApuracaoDiagnostico = {
  receitaSemCustoCadastrado: number;
  linhasSemCustoCadastrado: number;
  creditoPisCofinsPerdidoEstimado: number;
};

export type ApuracaoConsolidada = {
  pis: ApuracaoImpostoLinha;
  cofins: ApuracaoImpostoLinha;
  pisCofinsLiquido: number;
  icms: ApuracaoImpostoLinha & {
    icmsSemDifalDebito: number;
    difalDebito: number;
  };
  icmsARecolherSpEstimado: number;
  /** DIFAL a recolher — só das UFs em que a empresa recolhe. */
  difalARecolherEstimado: number;
  /** DIFAL calculado das UFs em que a empresa não recolhe (configuração). Ausente em relatórios antigos. */
  difalNaoRecolhidoEstimado?: number;
  difalPorUf: Record<string, number>;
  /** ICMS-ST recuperável estimado (venda interestadual de produto com ST). Ausente em snapshots antigos. */
  icmsStRecuperavelEstimado?: number;
  diagnostico: ApuracaoDiagnostico;
};

export type RelatorioConsolidado = {
  faturamento: number;
  pisCofinsLiquido: number;
  apuracao?: ApuracaoConsolidada;
  /** ICMS interno ou interestadual (sem DIFAL). Ausente em snapshots antigos. */
  icmsSemDifalTotal?: number;
  /** DIFAL (UF destino, EC 87/2015). Ausente em snapshots antigos. */
  difalTotal?: number;
  /** Crédito 9,25% sobre tarifa Meli + ADS + Frete. Ausente em snapshots antigos. */
  creditoOutrasDespesasTotal?: number;
  /** Crédito 9,25% sobre custos fixos cadastrados (ex.: aluguel), nível consolidado (não por transação). Ausente em snapshots antigos. */
  creditoCustosFixosTotal?: number;
  /** Base cadastrada (soma dos itens, sem rateio) — pra transparência do rateio na UI. */
  creditoCustosFixosBaseRegistrada?: number;
  /** Base efetivamente creditável (já rateada por dias corridos, se mês em andamento). */
  creditoCustosFixosBaseCreditavel?: number;
  /** DIFAL calculado mas não recolhido (configuração da empresa) — fora do imposto. Ausente em relatórios antigos. */
  difalNaoRecolhidoTotal?: number;
  icmsDifalTotal: number;
  /** Crédito de ICMS da compra (NF de entrada + ST recuperável). Ausente em snapshots antigos. */
  icmsCreditoCompraTotal?: number;
  /**
   * Imposto operacional do mês: PIS/COFINS líquido + ICMS/DIFAL − créditos.
   * É o total que o DRE usa (por produto). Ausente em snapshots antigos — usar
   * `impostoOperacionalTotalRelatorio`.
   */
  impostoOperacionalTotal?: number;
  /** Receita das vendas sem dados fiscais do comprador (fora da apuração). */
  faturamentoSemDadosFiscais?: number;
  cbsIbsInformativoTotal: number;
  margemOperacional: number;
  /** @deprecated Snapshots antigos — use margemOperacional */
  margemLiquida?: number;
  /** @deprecated Snapshots antigos — removido do cálculo */
  irpjEstimado?: number;
  /** @deprecated Snapshots antigos — removido do cálculo */
  csllEstimado?: number;
  transacoesIncluidas: number;
  transacoesExcluidas: number;
  transacoesSemBillingInfo: number;
};

export type TaxReportPayload = {
  year: number;
  month: number;
  /** Presentes só em relatórios de período (filtro de dias); ausentes em snapshots mensais normais. */
  periodFrom?: string;
  periodTo?: string;
  consolidado: RelatorioConsolidado;
  porSku: SkuAggregation[];
  /** Detalhes por venda na raiz; vazio em snapshots persistidos (ver porSku[].transacoes). */
  transacoes?: DetalhamentoTributario[];
  overrides: Record<string, ManualFiscalOverride>;
  meta: {
    /** Versão do relatório: quando este cálculo foi feito (= `generatedAt`). */
    geradoEm: string;
    /**
     * Quando os pedidos foram buscados no ML. Igual a `geradoEm` numa geração
     * completa; o recálculo com os dados salvos mantém a data original. É ela
     * que diz se o relatório cobre o mês inteiro. Ausente em relatórios antigos
     * (lá a busca e o cálculo foram juntos: usar `geradoEm`).
     */
    pedidosBuscadosEm?: string;
    /** `dados_salvos` = recalculado sobre as vendas já gravadas, sem chamar o ML. */
    origemCalculo?: "ml" | "dados_salvos";
    pedidosProcessados: number;
    linhasProcessadas: number;
    semBillingInfo: number;
    duracaoMs: number;
    taxRegime: string;
    originUf: string;
    /**
     * Configuração de DIFAL usada (`difalCollectionKey`: `all`, `none` ou
     * `some:RJ,MG`). Ausente em relatórios antigos = `all`.
     */
    difalRecolhimento?: string;
  };
};

/**
 * Estado do relatório do mês na tela do tributário: o que está gravado (é o
 * que o DRE usa), se a tela recalculou algo diferente, se precisa recalcular e
 * se o DRE do mês já usa esta versão.
 */
export type TaxReportScreenStatus = {
  saved: { tax: number; revenue: number; generatedAt: string };
  /** A tela recalculou (relatório antigo / custo cadastrado depois) e o resultado difere do gravado. */
  unsavedRecalc: boolean;
  staleness: TaxReportStaleness;
  /** DRE do mesmo mês (null = mês sem DRE). */
  dre: {
    usesThisVersion: boolean;
    taxErp: number;
    /** Linha de imposto ajustada à mão — não é atualizada sozinha. */
    manualEdit: boolean;
  } | null;
};

/**
 * Prévia de "Atualizar cálculo" (recálculo com as vendas salvas), antes de
 * gravar: como fica o mês no tributário e o imposto do DRE que acompanha.
 */
export type TaxRecalcPreview = {
  report: {
    before: { tax: number; revenue: number };
    after: { tax: number; revenue: number };
  };
  dre: TaxReportDreFollowUp;
};

/** Resultado de atualizar o imposto do DRE depois de recalcular o tributário. */
export type TaxReportDreFollowUp = {
  status: "updated" | "unchanged" | "manual_edit" | "no_snapshot" | "needs_sync" | "failed";
  previousTaxErp: number | null;
  taxErp: number | null;
};

/** O que o servidor acabou de gravar — a tela confirma ao usuário que salvou. */
export type TaxReportSavedSummary = {
  revenue: number;
  orders: number;
};

export type TaxCompanyConfig = {
  taxRegime: "LUCRO_REAL" | "LUCRO_PRESUMIDO" | "SIMPLES";
  originUf: string;
  pisRatePercent: number;
  cofinsRatePercent: number;
  excludeIcmsFromPisCofinsBase: boolean;
  /** Credita ICMS-ST recuperável (venda interestadual de produto com ST) na apuração. */
  considerIcmsStRecuperavel: boolean;
  /** Alíquota efetiva do DAS (Simples Nacional), informada manualmente. `null` = ainda não configurada. */
  simplesAliquotaEfetivaPercent: number | null;
  /**
   * Onde a empresa recolhe o DIFAL das vendas interestaduais a não
   * contribuinte. Ausente = `all` (a lei, comportamento antigo).
   */
  difalCollection?: DifalCollectionMode;
  /** UFs de destino em que recolhe, quando `difalCollection = some`. */
  difalCollectedUfs?: string[];
};

export type DifalCollectionMode = "all" | "none" | "some";

export type IcmsRateRow = {
  uf: string;
  aliquotaBase: number;
  fcp: number;
};
