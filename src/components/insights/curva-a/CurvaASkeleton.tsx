import { Skeleton } from "@/components/ui/skeleton";

export function CurvaASkeleton() {
  return (
    <div className="space-y-8" aria-hidden>
      <Skeleton className="h-80 rounded-3xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-[28rem] rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
