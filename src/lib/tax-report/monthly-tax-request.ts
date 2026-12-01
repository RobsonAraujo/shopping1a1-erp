import { z } from "zod";
import { yearMonthQuerySchema } from "@/lib/api/api-validation";
import { BRAZILIAN_UFS } from "@/lib/tax-report/brazilian-ufs";

/*
 * Entrada de `/api/reports/monthly-tax` (o GET usa `parseYearMonthQuery`). Só
 * valida a forma do pedido e aceita o mesmo que a rota já aceitava (ano e mês
 * via `Number(...)`, ano ≥ 2000). Nenhuma regra de imposto mora aqui (TRI-10
 * fica em `service/`).
 */

const manualFiscalOverrideSchema = z.strictObject({
  ufDestino: z.enum(BRAZILIAN_UFS),
  contribuinteIcms: z.boolean(),
  tipoDocumento: z.enum(["CPF", "CNPJ", "UNKNOWN"]).optional(),
});

/**
 * Pedido de gerar o relatório de um mês: usado pelo Tributário e pela simulação
 * do Simples Nacional (`/api/reports/simples-nacional/simulacao`).
 */
export const reportGenerationBodySchema = yearMonthQuerySchema.extend({
  force: z.boolean().optional(),
  stream: z.boolean().optional(),
});

export const monthlyTaxPostBodySchema = reportGenerationBodySchema.extend({
  /**
   * `recompute` = recalcular sobre as vendas já salvas (cadastro, nivelamento,
   * configuração e custos fixos atuais), sem chamar o ML. `preview` = o mesmo
   * cálculo sem gravar nada (antes → depois, inclusive do imposto do DRE).
   */
  mode: z.enum(["recompute", "preview"]).optional(),
  /** Correção manual de UF/contribuinte por pedido. Nenhuma tela envia hoje. */
  overrides: z.record(z.string(), manualFiscalOverrideSchema).optional(),
});

export type MonthlyTaxPostBody = z.infer<typeof monthlyTaxPostBodySchema>;
