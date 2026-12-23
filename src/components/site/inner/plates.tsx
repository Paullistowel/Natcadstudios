import { cn } from "@/components/ui/cn";

/**
 * Backdrop of coloured plates for a Scene. Plate i wipes up over plate i-1 as scroll reaches its viewport, and its
 * contents travel slightly slower than the edge. `n` plates pair with `n` viewports of content.
 */
export function Plates({ items }: { items: { key: string; ground: string; node: React.ReactNode }[] }) {
  const n = items.length;
  return (
    <>
      {items.map((it, i) => {
        const gap = `(${i} - var(--p) * ${n - 1})`;
        return (
          <div key={it.key} className={cn("absolute inset-0 overflow-hidden", it.ground)} style={i ? { clipPath: `inset(clamp(0%, calc(${gap} * 100%), 100%) 0 0 0)`, visibility: "visible" } : undefined}>
            <div className="absolute inset-0 will-change-transform" style={{ transform: `translate3d(0, calc(${gap} * 34%), 0)` }}>{it.node}</div>
          </div>
        );
      })}
    </>
  );
}
