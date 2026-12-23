import { cn } from "@/components/ui/cn";

/** Shimmering placeholder block (CSS-only; static under reduced motion). */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("ws-skeleton block rounded-xs", className)} />;
}

/** Rows of a table while its data loads. */
export function TableSkeleton({ rows = 6, cols = 5, className }: { rows?: number; cols?: number; className?: string }) {
  const widths = ["w-24", "w-40", "w-28", "w-20", "w-24", "w-16", "w-32"];
  return (
    <div className={cn("w-full overflow-hidden", className)} aria-hidden>
      <div className="flex gap-6 border-b border-studio-text pb-3">
        {Array.from({ length: cols }, (_, c) => <Skeleton key={c} className={cn("h-2.5 shrink-0", widths[c % widths.length])} />)}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-6 border-b border-studio-line py-4">
          {Array.from({ length: cols }, (_, c) => <Skeleton key={c} className={cn("h-3 shrink-0", widths[(c + r) % widths.length])} />)}
        </div>
      ))}
    </div>
  );
}

/** Page skeleton with the same header and plate geometry as the loaded page, so nothing shifts. */
export function PageSkeleton({ header = true }: { header?: boolean }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading</span>
      {header && (
        <div className="px-4 pt-4 pb-6 sm:px-6 lg:px-8 lg:pt-6">
          <div className="flex h-9 items-center"><Skeleton className="h-3 w-40" /></div>
          <Skeleton className="mt-6 h-[clamp(2rem,4vw,3.5rem)] w-80 max-w-full lg:mt-9" />
        </div>
      )}
      <div className="px-2 pb-2 lg:px-0 lg:pb-3">
        <div className="min-h-[60vh] rounded-[var(--r-frame)] bg-studio-panel px-4 py-6 sm:px-6 lg:px-8 lg:py-8"><TableSkeleton /></div>
      </div>
    </div>
  );
}
