import type { ReactNode } from "react";
import { STATUS_PILL_CLASS, type StatusTone } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

/** Etiqueta de estado com bolinha: diz como algo está indo (tom semântico). */
export function StatusPill({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  const toneClass = STATUS_PILL_CLASS[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        toneClass.wrap,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", toneClass.dot)} aria-hidden />
      {children}
    </span>
  );
}
