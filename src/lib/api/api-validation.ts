import { NextResponse } from "next/server";
import { z, type ZodType } from "zod";

/** Common `{ year, month }` shape reused across DRE/tax-report write routes. */
export const yearMonthSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
});

/**
 * `{ year, month }` vindo de query string (`"2026"`) ou de JSON (`2026`), com a
 * mesma regra que as rotas de relatório aplicavam à mão: `Number(...)` inteiro,
 * ano ≥ 2000 (sem teto) e mês de 1 a 12. Para estender num body:
 * `yearMonthQuerySchema.extend({ ... })`.
 */
export const yearMonthQuerySchema = z.object({
  year: z.coerce.number().int().min(2000),
  month: z.coerce.number().int().min(1).max(12),
});

export type ParsedBody<T> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse };

export type ParseOptions = {
  /**
   * Código devolvido em `error` quando a validação falha, para o usuário ver
   * uma mensagem específica (precisa estar traduzido em `api-client-error.ts`).
   * Padrão: `"Validation failed"`, traduzido como "Confira os dados preenchidos".
   */
  errorCode?: string;
};

function validationErrorResponse(error: z.ZodError, errorCode = "Validation failed"): NextResponse {
  return NextResponse.json(
    {
      error: errorCode,
      issues: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    },
    { status: 400 },
  );
}

/** Parses a Request body as JSON and validates it against a zod schema.
 * Returns `{ ok: true, data }` on success, or `{ ok: false, response }` with a
 * ready-to-return 400 response describing the first validation failure. */
export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>,
  options: ParseOptions = {},
): Promise<ParsedBody<T>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid JSON" }, { status: 400 }),
    };
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    return { ok: false, response: validationErrorResponse(result.error, options.errorCode) };
  }
  return { ok: true, data: result.data };
}

/**
 * Lê `?year=&month=` com o {@link yearMonthQuerySchema}. Se faltar ou for
 * inválido, a resposta pronta traz `invalid_year_month` ("Escolha um mês e ano
 * válidos.").
 */
export function parseYearMonthQuery(
  searchParams: URLSearchParams,
): ParsedBody<z.infer<typeof yearMonthQuerySchema>> {
  return parseQuery(
    {
      year: searchParams.get("year") ?? undefined,
      month: searchParams.get("month") ?? undefined,
    },
    yearMonthQuerySchema,
    { errorCode: "invalid_year_month" },
  );
}

/** Same as {@link parseJsonBody}, but for query params already parsed into a
 * plain object (e.g. `Object.fromEntries(request.nextUrl.searchParams)`). */
export function parseQuery<T>(
  query: Record<string, string | undefined>,
  schema: ZodType<T>,
  options: ParseOptions = {},
): ParsedBody<T> {
  const result = schema.safeParse(query);
  if (!result.success) {
    return { ok: false, response: validationErrorResponse(result.error, options.errorCode) };
  }
  return { ok: true, data: result.data };
}

export async function readSingleFileField(
  request: Request,
  fieldName: string,
  options: { maxBytes: number; allowedExtensions: string[] },
): Promise<
  | { ok: true; file: File; buffer: Buffer; form: FormData }
  | { ok: false; response: NextResponse }
> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Formulário inválido." },
        { status: 400 },
      ),
    };
  }
  const value = form.get(fieldName);
  if (!(value instanceof File) || value.size === 0) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Arquivo obrigatório." },
        { status: 400 },
      ),
    };
  }
  if (value.size > options.maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Arquivo maior do que o limite permitido." },
        { status: 400 },
      ),
    };
  }
  const name = value.name.toLowerCase();
  const allowed = options.allowedExtensions.some((ext) => name.endsWith(ext));
  if (!allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Envie um arquivo .xlsx." },
        { status: 400 },
      ),
    };
  }
  const buffer = Buffer.from(await value.arrayBuffer());
  return { ok: true, file: value, buffer, form };
}

/** Id de anúncio do Mercado Livre (`MLB123…`) vindo de param ou body. */
export const mlItemIdSchema = z.string().regex(/^[A-Z]{3}\d+$/, "mlItemId inválido");
