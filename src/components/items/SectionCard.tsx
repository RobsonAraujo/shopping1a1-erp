import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

/** Cartão de um bloco da página do anúncio: título pequeno, conteúdo e ações no rodapé. */
export function SectionCard({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Card className="flex h-full flex-col rounded-3xl p-6 sm:p-8">
      <h2 className="text-sm text-[var(--muted-foreground)]">{title}</h2>
      <div className="mt-2 flex-1">{children}</div>
      {actions ? <div className="mt-8 flex flex-wrap gap-3">{actions}</div> : null}
    </Card>
  );
}
