import Image from "next/image";
import { model, type RenderVariant } from "@/content/models";
import { cn } from "@/components/ui/cn";

/**
 * A render of one of the owner's models. `cut` renders are trimmed to the machine's silhouette, so they can cross
 * plate edges and sit behind or over type; size them with width classes and let the height follow.
 */
export function Part({
  slug, variant = "cut", className, sizes = "(min-width: 1024px) 50vw, 100vw", priority, eager, fill = false, alt,
}: { slug: string; variant?: RenderVariant; className?: string; sizes?: string; priority?: boolean; /** Load without waiting for the viewport: for plates that scroll reveals by clipping. */ eager?: boolean; fill?: boolean; alt?: string }) {
  const m = model(slug);
  const r = m.renders[variant] ?? m.renders.dark;
  const text = alt ?? `${m.name}${m.partNumber ? `, part ${m.partNumber}` : ""}. ${m.description}`;
  if (fill) return <Image src={r.src} alt={text} fill sizes={sizes} priority={priority} className={cn("object-cover", className)} />;
  return <Image src={r.src} alt={text} width={r.width} height={r.height} sizes={sizes} priority={priority} loading={eager && !priority ? "eager" : undefined} className={cn("h-auto max-w-none select-none", className)} draggable={false} />;
}

/** Drawing-style caption: part number, then name. */
export function PartCaption({ slug, className }: { slug: string; className?: string }) {
  const m = model(slug);
  return (
    <span className={cn("block text-[13px] leading-snug", className)}>
      {m.partNumber && <span className="block font-mono text-[12px]">{m.partNumber}</span>}
      {m.name}
    </span>
  );
}
