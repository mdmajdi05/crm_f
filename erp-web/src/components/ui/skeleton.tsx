import { cn } from "@/lib/cn";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4 w-full", className)} aria-hidden="true" />;
}

export function TableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-0" aria-busy="true">
      <span className="sr-only">Loading content</span>
      <div className="flex gap-4 border-b border-line bg-subtle/50 px-4 py-3">
        {Array.from({ length: columns }).map((_, index) => (
          <Skeleton key={`head-${index.toString()}`} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, row) => (
        <div
          key={`row-${row.toString()}`}
          className="flex items-center gap-4 border-b border-line px-4 py-4 last:border-b-0"
        >
          {Array.from({ length: columns }).map((_, column) => (
            <Skeleton key={`cell-${row.toString()}-${column.toString()}`} className="h-5 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="rounded-xl border border-line bg-surface p-5 shadow-card" aria-busy="true">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-4 h-8 w-16" />
      <Skeleton className="mt-3 h-3 w-32" />
    </div>
  );
}
