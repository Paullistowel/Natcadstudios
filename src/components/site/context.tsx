import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/components/ui/cn";

export type Point = { title: string; text: string; href?: string };

/**
 * The reading section of a page: one heading, one short lead, and a few titled points set in ruled columns. It sits on
 * a solid ground between immersive stages, so a page always explains itself in one place.
 */
export function Context({ title, lead, points, action, night, ordered, className, id }: {
  title: string; lead?: string; points: Point[]; action?: React.ReactNode; night?: boolean; ordered?: boolean; className?: string; id?: string;
}) {
  const List = ordered ? "ol" : "ul";
  return (
    <section id={id} data-header-theme={night ? "dark" : "light"} className={cn("bleed relative", night ? "theme-night" : "bg-paper", className)}>
      <div className="px-5 py-20 sm:px-8 lg:px-10 lg:py-32">
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-12">
          <h2 className={cn("max-w-[12ch] text-[clamp(2.4rem,5.2vw,5.6rem)] font-medium leading-[0.92] tracking-[-0.055em] lg:col-span-7", night ? "text-white" : "text-ink")}>{title}</h2>
          {(lead || action) && (
            <div className="lg:col-span-5 lg:pt-2">
              {lead && <p className={cn("max-w-[46ch] text-[clamp(1.1rem,1.35vw,1.4rem)] leading-[1.45] tracking-[-0.012em]", night ? "text-night-text" : "text-ink-2")}>{lead}</p>}
              {action && <div className="mt-7">{action}</div>}
            </div>
          )}
        </div>
        <List className={cn("mt-14 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:mt-20", points.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
          {points.map((p, i) => (
            <li key={p.title} className={cn("relative border-t pt-5", night ? "border-white/25" : "border-ink/25")}>
              <span aria-hidden className="hex-mark absolute -top-[6px] left-0" />
              <h3 className={cn("text-[20px] font-medium leading-[1.2] tracking-[-0.03em]", night ? "text-white" : "text-ink")}>
                {ordered && <span className={cn("mr-3 font-mono text-[14px] tracking-normal", night ? "text-night-mute" : "text-mist")}>{i + 1}</span>}
                {p.href ? <Link href={p.href} className="group inline-flex items-center gap-1.5 underline-offset-[5px] hover:underline">{p.title}<ArrowUpRight className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden /></Link> : p.title}
              </h3>
              <p className={cn("mt-3 max-w-[42ch] text-[16px] leading-[1.55]", night ? "text-night-text/85" : "text-ink-2")}>{p.text}</p>
            </li>
          ))}
        </List>
      </div>
    </section>
  );
}
