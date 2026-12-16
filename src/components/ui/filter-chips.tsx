import { FILTER_CHIP_CLASS, type FilterChipTone } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

export type FilterChip<T extends string> = {
  id: T;
  label: string;
  count: number;
  /** Sem tom = `primary`, o chip neutro de "todos". */
  tone?: FilterChipTone;
};

/**
 * Filtro rápido de escolha única: chips com contagem, um só ligado por vez
 * (`aria-pressed`). Quem usa decide quais chips mostrar (ex.: esconder um
 * filtro de pendência zerado).
 */
export function FilterChips<T extends string>({
  chips,
  value,
  onValueChange,
  ariaLabel,
  className,
}: {
  chips: readonly FilterChip<T>[];
  value: T;
  onValueChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      {chips.map((chip) => {
        const tone = FILTER_CHIP_CLASS[chip.tone ?? "primary"];
        const active = chip.id === value;
        return (
          <button
            key={chip.id}
            type="button"
            aria-pressed={active}
            onClick={() => onValueChange(chip.id)}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-1",
              active ? tone.active : tone.idle,
            )}
          >
            <span className={cn("size-2 rounded-full", tone.dot)} aria-hidden />
            {chip.label}
            <span
              className={cn(
                "rounded-full px-1.5 font-semibold tabular-nums",
                tone.count,
              )}
            >
              {chip.count.toLocaleString("pt-BR")}
            </span>
          </button>
        );
      })}
    </div>
  );
}
