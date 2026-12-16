import { Button } from "@/components/ui/button";

/** Lista vazia: diz por quê e, com filtro ligado, oferece limpar. */
export function ProductsTableEmpty({
  message,
  onClearFilters,
}: {
  message: string;
  onClearFilters?: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-[var(--muted-foreground)]">
      <p>{message}</p>
      {onClearFilters ? (
        <Button type="button" variant="outline" size="sm" onClick={onClearFilters}>
          Limpar filtros
        </Button>
      ) : null}
    </div>
  );
}
