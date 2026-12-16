import Link from "next/link";
import type { ComponentProps } from "react";
import { ExternalLink } from "lucide-react";
import { itemPageHref } from "@/lib/items/item-page-href";
import { cn } from "@/lib/utils";

type ItemPageLinkProps = Omit<ComponentProps<typeof Link>, "href" | "prefetch"> & {
  mlItemId: string;
};

/**
 * Abre a página do anúncio na Maipo. Sem prefetch: numa lista seriam dezenas
 * de leituras do anúncio no ML só de abrir a tela.
 */
export function ItemPageLink({ mlItemId, className, children, ...rest }: ItemPageLinkProps) {
  return (
    <Link
      {...rest}
      href={itemPageHref(mlItemId)}
      prefetch={false}
      className={cn(
        "rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** Atalho discreto para o anúncio no Mercado Livre, ao lado do título que abre a Maipo. */
export function MercadoLivreIconLink({
  href,
  title,
  verb = "Ver",
  className,
}: {
  href: string;
  /** Título do anúncio, para o leitor de tela dizer qual anúncio abre. */
  title: string;
  /** "Editar" quando o link leva à edição do anúncio no ML. */
  verb?: "Ver" | "Editar";
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${verb} ${title} no Mercado Livre`}
      title={`${verb} no Mercado Livre`}
      className={cn(
        "inline-flex shrink-0 items-center rounded-sm p-0.5 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        className,
      )}
    >
      <ExternalLink className="size-3.5" aria-hidden />
    </a>
  );
}
