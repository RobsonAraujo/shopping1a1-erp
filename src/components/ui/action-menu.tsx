"use client";

import {
  createContext,
  useContext,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const CloseMenuContext = createContext<() => void>(() => {});

/**
 * Menu de ações ancorado num botão (o "⋯" de uma linha, o "Importar ▾" de um
 * cabeçalho). Cada item fecha o menu antes de rodar a ação, para um diálogo
 * aberto por ela não disputar o foco com o popover.
 */
export function ActionMenu({
  trigger,
  children,
  align = "end",
  className,
}: {
  /** Um único elemento focável (vai com `asChild` no gatilho). */
  trigger: ReactElement;
  children: ReactNode;
  align?: "start" | "end";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align={align}
        sideOffset={4}
        className={cn("w-64 p-1", className)}
      >
        <CloseMenuContext.Provider value={() => setOpen(false)}>
          <ul className="flex flex-col">{children}</ul>
        </CloseMenuContext.Provider>
      </PopoverContent>
    </Popover>
  );
}

export function ActionMenuItem({
  icon: Icon,
  label,
  description,
  destructive = false,
  disabled = false,
  onSelect,
}: {
  icon?: LucideIcon;
  label: string;
  /** Uma linha em cinza dizendo o que a ação faz. */
  description?: string;
  destructive?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  const close = useContext(CloseMenuContext);
  return (
    <li>
      <Button
        type="button"
        variant="ghost"
        disabled={disabled}
        onClick={() => {
          close();
          onSelect();
        }}
        className={cn(
          // `sm:h-auto` também: o Button fixa `sm:h-10`, que o `h-auto` sozinho
          // não anula; no desktop a descrição vazava por cima do item de baixo.
          "h-auto w-full items-start justify-start gap-2.5 whitespace-normal px-2.5 py-2 text-left sm:h-auto",
          destructive &&
            "text-[var(--destructive)] hover:text-[var(--destructive)]",
        )}
      >
        {Icon ? <Icon className="mt-0.5" aria-hidden /> : null}
        <span className="min-w-0">
          <span className="block text-sm font-medium">{label}</span>
          {description ? (
            <span className="mt-0.5 block text-xs font-normal leading-snug text-[var(--muted-foreground)]">
              {description}
            </span>
          ) : null}
        </span>
      </Button>
    </li>
  );
}

export function ActionMenuSeparator() {
  return <li aria-hidden className="mx-1 my-1 border-t border-[var(--border)]" />;
}
