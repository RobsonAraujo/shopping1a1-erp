import * as React from "react";
import { cn } from "@/lib/utils";

/** Campo de texto de várias linhas (shadcn), com as cores e o foco do
 * `FormInput`. Cresce com o conteúdo (`field-sizing-content`). */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-base text-[var(--foreground)] shadow-sm transition-colors sm:text-sm",
        "placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-[var(--destructive)]",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
