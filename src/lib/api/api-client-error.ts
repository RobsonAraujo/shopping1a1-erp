import { kanbanNotesConfig } from "@/config/kanban";
import { captureError } from "@/lib/infra/error-tracking";

export const GENERIC_USER_ERROR =
  "Não foi possível concluir esta ação. Tente novamente em instantes.";

export const OAUTH_GENERIC_ERROR =
  "Não foi possível concluir o login com o Mercado Livre. Tente novamente.";

export const RATE_LIMIT_USER_ERROR =
  "O Mercado Livre está ocupado no momento. Aguarde um pouco e tente de novo.";

export const NETWORK_USER_ERROR =
  "Sem conexão no momento. Confira a internet e tente novamente.";

export const INVALID_DATE_RANGE_USER_ERROR =
  "Escolha um período válido: a data inicial precisa ser anterior ou igual à final, com no máximo 90 dias.";

const API_ERROR_MESSAGES: Record<string, string> = {
  // Quadros (Kanban): notas e "Desativar produto" pelo card
  product_status_update_failed: "Não foi possível mudar o status do produto.",
  product_not_registered:
    "Esse anúncio não tem cadastro em Produtos. Cadastre para poder desativar.",
  kanban_note_create_failed: "Não foi possível salvar a nota. Tente de novo.",
  kanban_note_delete_failed: "Não foi possível apagar a nota. Tente de novo.",
  kanban_notes_limit: `Este quadro já tem ${kanbanNotesConfig.maxPerBoard} notas. Apague algumas para adicionar novas.`,
  kanban_note_not_found: "Essa nota já tinha sido apagada. Atualize a página.",
  rotina_refresh_busy:
    "Já tem uma atualização dos anúncios rodando (talvez em outra aba). Espere ela terminar.",
  rotina_refresh_failed:
    "Não foi possível terminar a atualização. O que já foi calculado ficou salvo; tente de novo para continuar.",
  rotina_action_failed: "Não foi possível salvar esta ação. Tente de novo.",
  rotina_target_failed: "Não foi possível salvar a meta deste anúncio.",
  rotina_settings_failed: "Não foi possível salvar as metas.",
  rotina_listing_not_found: "Este anúncio não está mais nas Ações do dia. Atualize a página.",
  rotina_simulate_failed:
    "Não foi possível consultar taxa e frete no Mercado Livre agora. Tente de novo.",
  rotina_simulate_floor_failed: "Não foi possível calcular o mínimo agora. Tente de novo.",
  rotina_simulate_ads_failed: "Não foi possível ler o TACOS de hoje agora. Tente de novo.",
  stock_not_activated: "O estoque automático ainda não foi ativado nesta conta.",
  stock_already_activated: "O estoque automático já está ativado. Atualize a página.",
  stock_activation_failed:
    "Não foi possível preparar o estoque agora. Nada foi gravado; tente de novo em instantes.",
  stock_sync_busy: "Já tem uma sincronização do estoque rodando. Espere ela terminar.",
  stock_sync_failed:
    "Não foi possível terminar a sincronização. O que já foi lido ficou salvo; tente de novo.",
  stock_invalid_input: "Confira os dados preenchidos e tente de novo.",
  stock_item_not_found: "Este produto não está mais no estoque. Atualize a página.",
  stock_entry_not_found: "Esta entrada não existe mais. Atualize a página.",
  stock_entry_consumed:
    "Parte desta entrada já foi vendida, então ela não pode ser estornada. Use um ajuste.",
  stock_entry_reversed: "Esta entrada já foi estornada.",
  stock_review_not_found: "Esta pendência não existe mais. Atualize a página.",
  stock_review_closed: "Esta pendência já foi resolvida.",
  stock_action_failed: "Não foi possível salvar no estoque agora. Tente de novo.",
  stock_count_not_found: "Este inventário não existe mais. Atualize a página.",
  stock_count_closed: "Este inventário já foi aprovado ou cancelado.",
  stock_count_empty: "Nenhum produto com esse filtro para contar.",
  stock_count_open_exists:
    "Já existe um inventário em contagem com estes produtos. Aprove, cancele ou exclua aquele antes de criar outro.",
  stock_count_approved: "Inventário aprovado não pode ser excluído: ele já ajustou o estoque.",
  stock_count_changed: "A contagem mudou enquanto a aprovação era preparada. Confira e aprove de novo.",
  stock_movement_not_found: "Esta movimentação não pode ser desfeita. Atualize a página.",
  stock_movement_undone: "Esta entrada no Full já foi desfeita.",
  calculator_listing_not_found: "Este anúncio não está mais na sua loja. Atualize a página.",
  calculator_listing_inactive:
    "Este anúncio não está ativo nem pausado no Mercado Livre: não há preço de agora para calcular.",
  calculator_read_failed: "Não foi possível ler o anúncio no Mercado Livre agora. Tente de novo.",
  calculator_ads_failed: "Não foi possível ler o TACOS de 7 dias agora. Tente de novo.",
  calculator_simulate_failed:
    "Não foi possível consultar taxa e frete no Mercado Livre agora. Tente de novo.",
  calculator_floor_failed: "Não foi possível calcular o mínimo agora. Tente de novo.",
  dre_load_failed: "Não foi possível carregar o DRE. Tente novamente.",
  dre_sync_failed: "Não foi possível sincronizar o mês com o Mercado Livre.",
  dre_cost_value_failed: "Não foi possível salvar o valor do custo fixo.",
  dre_cost_items_failed: "Não foi possível carregar os custos fixos.",
  dre_cost_item_create_failed: "Não foi possível criar o custo fixo.",
  dre_cost_item_update_failed: "Não foi possível atualizar o custo fixo.",
  dre_cost_item_delete_failed: "Não foi possível remover o custo fixo.",
  dre_product_cost_leveling_failed:
    "Não foi possível carregar os nivelamentos de custo.",
  dre_product_cost_leveling_save_failed:
    "Não foi possível salvar o nivelamento de custo.",
  dre_product_cost_leveling_create_failed:
    "Não foi possível salvar o nivelamento de custo.",
  dre_product_cost_leveling_update_failed:
    "Não foi possível salvar o nivelamento de custo.",
  dre_product_cost_leveling_delete_failed:
    "Não foi possível excluir o nivelamento de custo.",
  dre_line_patch_failed: "Não foi possível atualizar esta linha do DRE.",
  dre_reconciliation_preview_failed: "Não foi possível ler a planilha de conciliação.",
  dre_reconciliation_review_failed: "Não foi possível carregar a conciliação salva.",
  dre_reconciliation_confirm_failed: "Não foi possível conciliar o mês.",
  dre_reconciliation_discard_failed: "Não foi possível descartar a conciliação.",
  dre_tax_refresh_failed: "Não foi possível atualizar o imposto do mês.",
  products_load_failed: "Não foi possível carregar os produtos.",
  product_load_failed: "Não foi possível carregar o produto.",
  product_create_failed: "Não foi possível criar o produto.",
  product_update_failed: "Não foi possível atualizar o produto.",
  product_delete_failed: "Não foi possível remover o produto.",
  product_option_remove_failed:
    "Não foi possível remover o cadastro da opção de venda. Tente de novo.",
  product_aliases_load_failed: "Não foi possível carregar os SKUs alias.",
  product_alias_create_failed: "Não foi possível adicionar o SKU alias.",
  product_alias_delete_failed: "Não foi possível remover o SKU alias.",
  full_shipments_load_failed: "Não foi possível carregar os envios Full.",
  full_shipment_create_failed: "Não foi possível registrar o envio Full.",
  full_shipment_update_failed: "Não foi possível atualizar o envio Full.",
  full_shipment_delete_failed: "Não foi possível excluir o envio Full.",
  full_shipments_import_failed:
    "Não foi possível importar coletas do faturamento ML.",
  full_shipment_save_failed: "Não foi possível salvar o envio Full.",
  products_suggestions_failed: "Não foi possível carregar sugestões de SKU.",
  ml_item_sku_failed: "Não foi possível buscar o SKU do anúncio no Mercado Livre.",
  product_sku_sync_failed: "Não foi possível sincronizar o SKU com o Mercado Livre.",
  products_sku_sync_failed: "Não foi possível sincronizar os SKUs com o Mercado Livre.",
  tax_settings_load_failed: "Não foi possível carregar as configurações fiscais.",
  tax_settings_update_failed: "Não foi possível salvar as configurações fiscais.",
  tax_config_load_failed: "Não foi possível carregar a configuração tributária.",
  tax_config_save_failed: "Não foi possível salvar a configuração tributária.",
  tax_fixed_cost_items_failed: "Não foi possível carregar os custos fixos fiscais.",
  tax_fixed_cost_item_create_failed: "Não foi possível criar o custo fixo.",
  tax_fixed_cost_item_update_failed: "Não foi possível atualizar o custo fixo.",
  tax_fixed_cost_item_delete_failed: "Não foi possível remover o custo fixo.",
  tax_fixed_cost_item_end_failed: "Não foi possível encerrar o custo fixo.",
  tax_fixed_cost_month_exclude_failed:
    "Não foi possível excluir o custo neste mês.",
  tax_fixed_cost_value_failed: "Não foi possível salvar o valor do custo fixo.",
  curva_a_refresh_failed:
    "Não foi possível ler suas vendas no Mercado Livre agora. Tente de novo em instantes.",
  revenue_simulations_list_failed: "Não foi possível carregar as simulações salvas.",
  revenue_simulation_create_failed: "Não foi possível salvar a simulação.",
  revenue_simulation_get_failed: "Não foi possível abrir a simulação.",
  revenue_simulation_update_failed:
    "Não foi possível salvar as alterações da simulação.",
  revenue_simulation_delete_failed: "Não foi possível excluir a simulação.",
  period_tax_load_failed: "Não foi possível carregar o relatório deste período.",
  invalid_date_range: INVALID_DATE_RANGE_USER_ERROR,
  monthly_tax_load_failed: "Não foi possível carregar o relatório tributário.",
  monthly_tax_generate_failed: "Não foi possível gerar o relatório tributário.",
  catalog_report_failed: "Não foi possível carregar o relatório de catálogo.",
  catalog_item_report_failed: "Não foi possível carregar o detalhe do anúncio.",
  catalog_snapshot_failed: "Não foi possível atualizar o snapshot de catálogo.",
  replenishment_board_failed: "Não foi possível carregar o quadro de reposição.",
  replenishment_sync_failed: "Não foi possível sincronizar o quadro de reposição.",
  replenishment_patch_failed: "Não foi possível atualizar o card de reposição.",
  kits_load_failed: "Não foi possível carregar os kits.",
  kit_create_failed: "Não foi possível criar o kit.",
  kit_update_failed: "Não foi possível atualizar o kit.",
  kit_delete_failed: "Não foi possível excluir o kit.",
  kit_candidates_load_failed: "Não foi possível carregar candidatos de kit.",
  inventory_get_failed: "Não foi possível carregar o estoque deste anúncio.",
  inventory_patch_failed: "Não foi possível atualizar o estoque.",
  stock_report_sales_adjustment_failed:
    "Não foi possível calcular o ajuste de vendas.",
  stock_attention_ack_failed: "Não foi possível marcar o alerta como visto.",
  items_failed: "Não foi possível carregar os anúncios.",
  item_failed: "Não foi possível carregar o anúncio.",
  financial_evaluation_failed:
    "Não foi possível carregar a lucratividade agora. Tente de novo em instantes.",
  sales_mix_failed:
    "Não foi possível consultar a forma de envio das vendas agora. Tente de novo em instantes.",
  invalid_item_id: "Anúncio inválido.",
  invalid_until: "Horário de corte inválido.",
  ml_unavailable:
    "O Mercado Livre não respondeu a tempo. Aguarde alguns segundos e tente de novo.",
  ml_rate_limited: RATE_LIMIT_USER_ERROR,
  min_prices_failed: "Não foi possível calcular os preços mínimos.",
  wholesale_settings_update_failed:
    "Não foi possível salvar as configurações de atacado.",
  wholesale_apply_failed: "Não foi possível aplicar os preços de atacado.",
  promotion_summary_failed: "Não foi possível carregar o resumo de promoções.",
  pma_alerts_failed: "Não foi possível carregar os anúncios abaixo do PMA.",
  catalog_eligible_failed:
    "Não foi possível carregar os anúncios elegíveis para catálogo.",
  finance_failed: "Não foi possível carregar o resultado do mês.",
  taxes_failed: "Não foi possível carregar os dados de faturamento por SKU.",
  stock_failed: "Não foi possível carregar o valor do estoque.",
  invalid_keys: "Não foi possível identificar quais dados carregar.",
  supplier_revenue_failed: "Não foi possível carregar a receita do fornecedor.",
  request_failed: GENERIC_USER_ERROR,
  stream_failed: "A atualização em tempo real foi interrompida. Tente de novo.",
  update_failed: GENERIC_USER_ERROR,
  unauthenticated: "Sessão expirada. Entre novamente.",
  no_organization: "Não encontramos sua empresa nesta conta. Entre novamente.",
  blocked: "Esta conta está pausada. Fale com o suporte para reativar.",
  organization_blocked: "Esta conta está pausada. Fale com o suporte para reativar.",
  Unauthorized: "Sessão expirada. Entre novamente.",
  "Invalid JSON": "Os dados enviados não puderam ser lidos. Tente novamente.",
  "Not found": "Não encontramos o que você pediu.",
  Forbidden: "Você não tem permissão para esta ação.",
  invalid_json: "Os dados enviados não puderam ser lidos. Tente novamente.",
  invalid_range: INVALID_DATE_RANGE_USER_ERROR,
  invalid_period: INVALID_DATE_RANGE_USER_ERROR,
  // Login com Mercado Livre (src/app/api/auth/mercadolibre/*)
  invalid_state: "Sua sessão de login expirou. Tente entrar novamente.",
  missing_code_or_state: OAUTH_GENERIC_ERROR,
  oauth_failed: OAUTH_GENERIC_ERROR,
  oauth_config:
    "Não foi possível iniciar o login com o Mercado Livre. Tente novamente em instantes ou fale com o suporte.",
  access_denied:
    "Login cancelado. Para continuar, autorize o acesso à sua conta do Mercado Livre.",
  // Strings técnicas em inglês devolvidas por algumas rotas — ver src/app/api/**/route.ts
  "Cycle not found": "Não encontramos este ciclo de reposição.",
  "Invalid status": "Status inválido para esta operação.",
  "Invalid status for cycle kind":
    "Esse status não é válido para este tipo de ciclo.",
  "Invalid year": "Informe um ano válido.",
  "Cost item not found": "Não encontramos este custo fixo.",
  "Name is required": "Informe um nome.",
  "No fields to update": "Nenhuma alteração para salvar.",
  "Failed to load profile":
    "Não foi possível carregar os dados do seu perfil no Mercado Livre.",
  "Product not found": "Não encontramos este produto.",
  // Validação de entrada (`parseJsonBody`/`parseQuery`; `errorCode` quando a rota quer algo específico)
  "Validation failed": "Confira os dados preenchidos e tente de novo.",
  invalid_year_month: "Escolha um mês e ano válidos.",
  invalid_fixed_cost: "Confira o valor e o mês do custo fixo.",
  invalid_status: "Status inválido.",
  invalid_board_kind: "Tipo de quadro inválido. Atualize a página.",
  invalid_item_ids: "Escolha ao menos um anúncio.",
  invalid_target_margin: "Informe a margem desejada.",
  invalid_wholesale_levels: "Escolha as faixas de atacado (1, 2 ou 3).",
  // Fornecedores e produtos
  suppliers_load_failed: "Não foi possível carregar os fornecedores.",
  supplier_create_failed: "Não foi possível cadastrar o fornecedor.",
  supplier_update_failed: "Não foi possível atualizar o fornecedor.",
  supplier_delete_failed: "Não foi possível excluir o fornecedor.",
  assigned_products_load_failed: "Não foi possível carregar os produtos deste fornecedor.",
  unassigned_products_load_failed: "Não foi possível carregar os produtos sem fornecedor.",
  product_supplier_update_failed: "Não foi possível trocar o fornecedor do produto.",
  product_status_update_failed: "Não foi possível mudar o status do produto.",
  products_bulk_import_failed: "Não foi possível importar os produtos.",
  // Quadros (Compras e Operações Full)
  kanban_columns_load_failed: "Não foi possível carregar as colunas do quadro.",
  kanban_column_create_failed: "Não foi possível criar a coluna.",
  kanban_column_update_failed: "Não foi possível atualizar a coluna.",
  kanban_column_delete_failed: "Não foi possível excluir a coluna.",
  kanban_columns_reorder_failed: "Não foi possível reordenar as colunas.",
  kanban_board_settings_update_failed: "Não foi possível salvar as configurações do quadro.",
  replenishment_move_failed: "Não foi possível mover o card. Tente de novo.",
  // Configurações e Home
  operational_settings_load_failed: "Não foi possível carregar as configurações de operação.",
  operational_settings_save_failed: "Não foi possível salvar as configurações de operação.",
  dre_display_settings_load_failed: "Não foi possível carregar as preferências de exibição do DRE.",
  dre_display_settings_update_failed: "Não foi possível salvar as preferências de exibição do DRE.",
  dashboard_layout_failed: "Não foi possível carregar ou salvar a organização da sua Home. Tente de novo.",
  catalog_losing_failed: "Não foi possível carregar os anúncios que estão perdendo no catálogo.",
  // Tributário, incentivo de ICMS, Simples Nacional e estoque
  tax_incentives_load_failed: "Não foi possível carregar os incentivos de ICMS.",
  tax_incentive_save_failed: "Não foi possível salvar o incentivo de ICMS.",
  tax_incentive_delete_failed: "Não foi possível excluir o incentivo de ICMS.",
  tax_dre_fixed_costs_failed: "Não foi possível carregar os custos fixos do DRE.",
  tax_dre_fixed_costs_import_failed: "Não foi possível trazer os custos fixos do DRE.",
  rbt12_load_failed: "Não foi possível carregar a receita dos últimos 12 meses (RBT12).",
  simulacao_load_failed: "Não foi possível carregar a simulação do Simples Nacional.",
  manual_snapshot_failed: "Não foi possível salvar o fechamento do estoque do mês.",
  no_valid_token: "Sua conexão com o Mercado Livre expirou. Entre novamente.",
};

/**
 * `true` se o código tem mensagem própria para o usuário. Usado pelo teste que
 * garante que toda rota devolve só códigos traduzidos.
 */
export function hasApiErrorMessage(code: string): boolean {
  return Object.hasOwn(API_ERROR_MESSAGES, code);
}

export function logClientError(context: string, error: unknown): void {
  console.error(`[user-feedback:${context}]`, error);
  captureError(error, { context });
}

/** `true` quando a busca foi cancelada de propósito (`AbortController`): não é falha e não vai para o log. */
export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function looksTechnical(message: string): boolean {
  const trimmed = message.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  if (
    /failed to fetch|networkerror|load failed|fetch failed|typeerror|aborterror/.test(
      lower,
    )
  ) {
    return true;
  }
  if (
    /rate.?limit|too many requests|\b429\b|quota exceeded|retry.?after/.test(
      lower,
    )
  ) {
    return true;
  }
  if (
    /yyyy-mm-dd|from e to|query param|status code|econnreset|etimedout|prisma|sqlstate|stack trace|\bmust be\b|\bis required\b|\bnot found\b|\bforbidden\b/.test(
      lower,
    )
  ) {
    return true;
  }
  if (/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(trimmed)) return true;
  if (/^[A-Z][A-Za-z]+Error:/.test(trimmed)) return true;
  if (/\.ts:\d+|\.js:\d+| at \w+ \(/.test(trimmed)) return true;
  return false;
}

function classifyTechnical(message: string): string {
  const lower = message.toLowerCase();
  if (
    /failed to fetch|networkerror|load failed|fetch failed|econnreset|etimedout/.test(
      lower,
    )
  ) {
    return NETWORK_USER_ERROR;
  }
  if (
    /rate.?limit|too many requests|\b429\b|quota exceeded/.test(lower)
  ) {
    return RATE_LIMIT_USER_ERROR;
  }
  if (/yyyy-mm-dd|from e to|invalid_date_range|invalid_range/.test(lower)) {
    return INVALID_DATE_RANGE_USER_ERROR;
  }
  return GENERIC_USER_ERROR;
}

export function formatApiErrorMessage(codeOrMessage: string): string {
  const mapped = API_ERROR_MESSAGES[codeOrMessage];
  if (mapped) return mapped;
  if (looksTechnical(codeOrMessage)) {
    logClientError("unmapped_api_error", codeOrMessage);
    return classifyTechnical(codeOrMessage);
  }
  return codeOrMessage;
}

export async function readApiError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const json = (await response.json()) as { error?: string; message?: string };
    if (json.message?.trim()) {
      return formatApiErrorMessage(json.message.trim());
    }
    if (json.error?.trim()) {
      return formatApiErrorMessage(json.error.trim());
    }
  } catch {
    /* body vazio ou não-JSON */
  }
  return formatApiErrorMessage(fallback);
}
