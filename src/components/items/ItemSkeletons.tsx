import { Skeleton } from "@/components/ui/skeleton";

export function ItemSalesSkeleton() {
  return <Skeleton className="h-80 rounded-3xl" />;
}

export function ItemCardSkeleton() {
  return <Skeleton className="h-[30rem] rounded-3xl" />;
}

/** Enquanto o anúncio não chega: o desenho da página inteira. */
export function ItemPageSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <Skeleton className="h-5 w-64" />
      <Skeleton className="h-[26rem] rounded-3xl" />
      <ItemSalesSkeleton />
      <div className="grid gap-6 lg:grid-cols-2">
        <ItemCardSkeleton />
        <ItemCardSkeleton />
      </div>
    </div>
  );
}
