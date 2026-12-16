import type { ReactNode } from "react";
import { STATUS_TEXT_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

/**
 * Caixa da linha aberta ("Números do anúncio", "Até onde dá para ir"): fundo
 * branco, título em frase normal e os números numa grade de duas colunas.
 */
export function RotinaFigurePanel({
  title,
  children,
  footer,
  className,
}: {
  title: string;
  children: ReactNode;
  /** Avisos e notas embaixo da grade. */
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn("rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3.5", className)}
    >
      <h4 className="text-sm font-semibold text-[var(--foreground)]">{title}</h4>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3.5">{children}</dl>
      {footer ? <div className="mt-3 space-y-2 text-sm leading-relaxed">{footer}</div> : null}
    </section>
  );
}

/** Uma célula da grade: rótulo em cima, valor embaixo, nota opcional. */
export function RotinaFigureCell({
  label,
  value,
  hint,
  warn = false,
  emphasis = false,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  /** Pede atenção (âmbar). */
  warn?: boolean;
  /** O número que vale (o piso, o teto): maior. */
  emphasis?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-[var(--muted-foreground)]">{label}</dt>
      <dd
        className={cn(
          "mt-0.5 font-semibold leading-tight tabular-nums text-[var(--foreground)]",
          emphasis ? "text-xl font-bold" : "text-[17px]",
          warn && STATUS_TEXT_CLASS.warning,
        )}
      >
        {value}
      </dd>
      {hint ? (
        <dd className="text-[13px] tabular-nums text-[var(--muted-foreground)]">{hint}</dd>
      ) : null}
    </div>
  );
}
