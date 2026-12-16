/**
 * Sistema de tom compartilhado — nasceu no Demonstrativo do DRE
 * (`dre-year-table.tsx`) e virou vocabulário do produto. Duas famílias que
 * não devem se misturar:
 *
 * - **Tom de categoria** (`CategoryTone`): nomeia um grupo (Custos
 *   Variáveis, Custo Fixo...). Nunca significa "bom" ou "ruim".
 * - **Tom semântico** (`StatusTone`): diz como está indo algo (atrasado,
 *   precisa de atenção, ok). Vive em badges/pills de estado, não em cards
 *   de agrupamento.
 */

export type CategoryTone = "primary" | "rose" | "amber" | "violet" | "emerald";

/** Ícone/badge de cabeçalho de categoria — fundo suave + texto colorido. */
export const CATEGORY_BADGE_CLASS: Record<CategoryTone, string> = {
  primary: "bg-[var(--primary)]/10 text-[var(--primary)]",
  rose: "bg-rose-50 text-rose-600",
  amber: "bg-amber-50 text-amber-600",
  violet: "bg-violet-50 text-violet-600",
  emerald: "bg-emerald-50 text-emerald-600",
};

/** Fundo sutil pra linha/seção inteira (tabelas densas), mais discreto que o badge. */
export const CATEGORY_ROW_TINT_CLASS: Record<CategoryTone, string> = {
  primary: "bg-[var(--primary)]/[0.06]",
  rose: "bg-rose-50/60",
  amber: "bg-amber-50/60",
  violet: "bg-violet-50/60",
  emerald: "bg-emerald-50/60",
};

/** Cor sólida pra bordas desenhadas via box-shadow (evita brigar com
 * border-collapse em tabelas nativas). */
export const CATEGORY_BORDER_COLOR: Record<CategoryTone, string> = {
  primary: "color-mix(in srgb, var(--primary) 45%, transparent)",
  rose: "#fda4af",
  amber: "#fcd34d",
  violet: "#c4b5fd",
  emerald: "#6ee7b7",
};

/** Cor do texto (sem fundo) — pra usar em números/ícones soltos. */
export const CATEGORY_TEXT_CLASS: Record<CategoryTone, string> = {
  primary: "text-[var(--primary)]",
  rose: "text-rose-600",
  amber: "text-amber-600",
  violet: "text-violet-600",
  emerald: "text-emerald-600",
};

/**
 * Cor pelo sinal do valor — verde pra positivo, vermelho pra negativo.
 * Único critério: matemática, não é tom de categoria nem de status.
 */
export function valueToneClass(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "text-[var(--muted-foreground)]";
  }
  if (value > 0) return "text-emerald-800";
  if (value < 0) return "text-rose-800";
  return "text-[var(--muted-foreground)]";
}

export type StatusTone = "danger" | "warning" | "ok" | "neutral";

/**
 * Pill de estado (não confundir com CategoryTone). "danger" reaproveita o
 * mesmo vermelho de `--destructive` do resto do app — é o único ponto onde
 * a cor semântica do produto já existia antes deste sistema.
 */
export const STATUS_PILL_CLASS: Record<
  StatusTone,
  { wrap: string; dot: string }
> = {
  danger: {
    wrap: "bg-rose-50 text-rose-700",
    dot: "bg-rose-600",
  },
  warning: {
    wrap: "bg-amber-50 text-amber-700",
    dot: "bg-amber-600",
  },
  ok: {
    wrap: "bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-600",
  },
  neutral: {
    wrap: "bg-[var(--muted)] text-[var(--muted-foreground)]",
    dot: "bg-[var(--muted-foreground)]",
  },
};

/**
 * Só o texto do estado, sem fundo — para frases e números soltos (veredito,
 * valor acima da meta, faixa a evitar). Mesmos tons de `STATUS_PILL_CLASS`.
 */
export const STATUS_TEXT_CLASS: Record<StatusTone, string> = {
  danger: "text-rose-700",
  warning: "text-amber-800",
  ok: "text-emerald-800",
  neutral: "text-[var(--muted-foreground)]",
};

/** Tom de um chip de filtro: `primary` para o chip neutro de "todos", e os
 * `StatusTone` para os que filtram um estado. */
export type FilterChipTone = "primary" | StatusTone;

/**
 * Chip de filtro (`FilterChips`). Cor discreta: bolinha e contador coloridos,
 * fundo só levemente tingido; o hover só pinta a borda na cor do filtro; o
 * ativo ganha borda e texto na cor, sem preenchimento sólido.
 */
export const FILTER_CHIP_CLASS: Record<
  FilterChipTone,
  { idle: string; active: string; dot: string; count: string }
> = {
  primary: {
    idle: "border-[var(--border)] bg-[var(--primary)]/[0.03] text-[var(--foreground)] hover:border-[var(--primary)]/40",
    active: "border-[var(--primary)]/40 bg-[var(--primary)]/[0.08] text-[var(--primary)]",
    dot: "bg-[var(--primary)]",
    count: "bg-[var(--primary)]/10 text-[var(--primary)]",
  },
  danger: {
    idle: "border-[var(--border)] bg-rose-500/[0.03] text-[var(--foreground)] hover:border-rose-300",
    active: "border-rose-300 bg-rose-500/[0.08] text-rose-700",
    dot: STATUS_PILL_CLASS.danger.dot,
    count: "bg-rose-500/10 text-rose-700",
  },
  warning: {
    idle: "border-[var(--border)] bg-amber-500/[0.04] text-[var(--foreground)] hover:border-amber-300",
    active: "border-amber-300 bg-amber-500/[0.10] text-amber-800",
    dot: STATUS_PILL_CLASS.warning.dot,
    count: "bg-amber-500/15 text-amber-800",
  },
  ok: {
    idle: "border-[var(--border)] bg-emerald-500/[0.03] text-[var(--foreground)] hover:border-emerald-300",
    active: "border-emerald-300 bg-emerald-500/[0.08] text-emerald-800",
    dot: STATUS_PILL_CLASS.ok.dot,
    count: "bg-emerald-500/10 text-emerald-800",
  },
  neutral: {
    idle: "border-[var(--border)] bg-[var(--muted)]/30 text-[var(--foreground)] hover:border-[var(--muted-foreground)]/40",
    active: "border-[var(--muted-foreground)]/40 bg-[var(--muted)] text-[var(--foreground)]",
    dot: STATUS_PILL_CLASS.neutral.dot,
    count: "bg-[var(--muted)] text-[var(--muted-foreground)]",
  },
};
