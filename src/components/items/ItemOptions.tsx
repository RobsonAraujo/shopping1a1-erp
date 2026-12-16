import Link from "next/link";
import type { ListingOption } from "@/lib/products/listing-groups/listing-groups";
import { listingOptionLabel } from "@/lib/products/listing-groups/listing-option-label";
import { cn } from "@/lib/utils";
import { itemPageHref } from "@/lib/items/item-page-href";

/** Troca entre as opções de venda do mesmo produto (Clássico, Premium…). */
export function ItemOptions({
  options,
  currentId,
}: {
  options: ListingOption[];
  currentId: string;
}) {
  return (
    <nav
      aria-label="Opções de venda deste produto"
      className="mt-6 border-t border-[var(--border)] pt-5"
    >
      <p className="text-xs text-[var(--muted-foreground)]">Opções de venda deste produto</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => {
          const isCurrent = option.mlItemId === currentId;
          return (
            <li key={option.mlItemId}>
              <Link
                href={itemPageHref(option.mlItemId)}
                prefetch={false}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "flex flex-col rounded-xl border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                  isCurrent
                    ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                    : "border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--muted)]",
                )}
              >
                {listingOptionLabel(option, options)}
                <span className="text-xs font-normal text-[var(--muted-foreground)]">
                  {option.mlItemId}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
