import { cn } from "@/components/ui/cn";

type Corner = "tl" | "tr" | "bl" | "br";

/** One pixel outside the frame, so its antialiased edge never shows around the cut. */
const POS: Record<Corner, string> = { tl: "-left-px -top-px", tr: "-right-px -top-px", bl: "-left-px -bottom-px", br: "-right-px -bottom-px" };
const INNER: Record<Corner, React.CSSProperties> = {
  tl: { borderBottomRightRadius: "var(--r-frame)" },
  tr: { borderBottomLeftRadius: "var(--r-frame)" },
  bl: { borderTopRightRadius: "var(--r-frame)" },
  br: { borderTopLeftRadius: "var(--r-frame)" },
};
/** Circle centre for the concave fillets: always the corner opposite the notch. */
const CENTRE: Record<Corner, string> = { tl: "100% 100%", tr: "0 100%", bl: "100% 0", br: "0 0" };
/** The two fillets: one continuing the horizontal frame edge, one the vertical. */
const EARS: Record<Corner, [React.CSSProperties, React.CSSProperties]> = {
  tl: [{ left: "100%", top: 0 }, { left: 0, top: "100%" }],
  tr: [{ right: "100%", top: 0 }, { right: 0, top: "100%" }],
  bl: [{ left: "100%", bottom: 0 }, { left: 0, bottom: "100%" }],
  br: [{ right: "100%", bottom: 0 }, { right: 0, bottom: "100%" }],
};

/** A block that bites into the corner of a NotchFrame. Its colour must match the plate behind the frame. */
export function Notch({ corner, children, className, surface = "var(--paper)" }: { corner: Corner; children?: React.ReactNode; className?: string; surface?: string }) {
  return (
    <div className={cn("absolute z-10", POS[corner], className)} style={{ background: surface, ...INNER[corner] }}>
      {EARS[corner].map((pos, i) => (
        <span
          key={i}
          aria-hidden
          className="pointer-events-none absolute size-[var(--r-frame)]"
          style={{ ...pos, background: `radial-gradient(circle at ${CENTRE[corner]}, transparent calc(var(--r-frame) - 0.5px), ${surface} var(--r-frame))` }}
        />
      ))}
      {children}
    </div>
  );
}

/**
 * Large rounded media frame whose corners can be cut by <Notch/> blocks (headline, menu button, caption).
 * `media` fills the frame; `children` holds notches and overlays.
 */
export function NotchFrame({ media, children, className }: { media: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <div className="absolute inset-0 overflow-hidden rounded-[var(--r-frame)] bg-graphite">{media}</div>
      {children}
    </div>
  );
}

/** Outline pill tags that interlock edge to edge. */
export function PillTags({ items, className }: { items: React.ReactNode[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap", className)}>
      {items.map((t, i) => (
        <li key={i} className="-ml-px -mt-px inline-flex h-8 items-center rounded-full border border-current px-4 text-[12px] font-medium leading-none first:ml-0">
          {t}
        </li>
      ))}
    </ul>
  );
}

/** Wide technical label with trailing colon, e.g. "Scope :" */
export function PlateLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-[13px] font-semibold tracking-[0.02em]", className)}>{children} :</p>;
}
