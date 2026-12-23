import Link from "next/link";
import { ArrowLeft, ArrowRight, Cpu, Plus, Wrench, CalendarClock } from "lucide-react";
import { cn } from "@/components/ui/cn";

/** Page-width column. Planes run full bleed behind it; only text and rules align to these edges. */
export function Container({ className, children, as: As = "div" }: { className?: string; children: React.ReactNode; as?: "div" | "section" | "header" }) {
  return <As className={cn("mx-auto w-full max-w-[1680px] px-5 sm:px-8 lg:px-10", className)}>{children}</As>;
}

const PLANE = { night: "theme-night", pearl: "bg-pearl", plate: "bg-plate", paper: "bg-paper" } as const;

/** A full-width plane whose colour runs under the site rail while its content stays clear of it (`bleed` in chrome.css). */
export function Plane({ tone, className, inner, children, ...rest }: { tone: keyof typeof PLANE; inner?: string; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn("bleed", PLANE[tone], className)} data-header-theme={tone === "night" ? "dark" : undefined} {...rest}>
      <div className={cn("px-5 sm:px-8 lg:px-10", inner)}>{children}</div>
    </section>
  );
}

/** Top offset for a first line of text at the left edge, level with the navigation pill at the right. */
export const HEADER_OFFSET = "pt-6 lg:pt-[calc(var(--rail-gap)+0.9rem)]";

export type ProseSection = { title: string | null; paras: string[]; bullets: string[] };

/**
 * Parses the small content format used by seeded and admin-managed bodies (blank-line paragraphs, "## " headings,
 * "- " bullets) into sections, so each page can set them in its own layout. No HTML is interpreted.
 */
export function parseProse(text: string): ProseSection[] {
  const out: ProseSection[] = [{ title: null, paras: [], bullets: [] }];
  for (const block of text.replace(/\r\n/g, "\n").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean)) {
    let lines = block.split("\n");
    if (lines[0].startsWith("## ")) {
      out.push({ title: lines[0].slice(3).trim(), paras: [], bullets: [] });
      lines = lines.slice(1);
      if (!lines.length) continue;
    }
    const cur = out[out.length - 1];
    if (lines.every((l) => l.trim().startsWith("- "))) cur.bullets.push(...lines.map((l) => l.trim().slice(2)));
    else cur.paras.push(lines.join(" ").trim());
  }
  return out.filter((s) => s.title || s.paras.length || s.bullets.length);
}

/** The page's one primary action, in oxblood. */
export function Action({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex h-13 items-center gap-3 rounded-full bg-[#8a1626] px-7 text-[15px] font-medium text-white transition-colors duration-200 hover:bg-[#a51c30]", className)}>
      {children} <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

/** Secondary detail, closed by default. Native, so it works without JS and is searchable in the page. */
export function Disclosure({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group/d border-t border-ink/20 last:border-b [.theme-night_&]:border-white/20">
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-4 text-[clamp(1.15rem,1.5vw,1.45rem)] font-medium tracking-[-0.03em] text-ink [.theme-night_&]:text-white [&::-webkit-details-marker]:hidden">
        {title}<Plus className="size-5 shrink-0 transition-transform duration-300 group-open/d:rotate-45" strokeWidth={1.5} aria-hidden />
      </summary>
      <div className="pb-9 pt-1">{children}</div>
    </details>
  );
}

/** Body copy for use inside a disclosure. */
export function Prose({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("max-w-[64ch] space-y-7 text-[16px] leading-[1.6] text-ink-2 [.theme-night_&]:text-night-text/85", className)}>
      {parseProse(text).map((s, i) => (
        <section key={i} className="space-y-3">
          {s.title && <h3 className="font-semibold text-ink [.theme-night_&]:text-white">{s.title}</h3>}
          {s.paras.map((p, j) => <p key={j}>{p}</p>)}
          {s.bullets.length > 0 && <ul>{s.bullets.map((b) => <li key={b} className="border-t border-line py-2.5 [.theme-night_&]:border-night-line">{b}</li>)}</ul>}
        </section>
      ))}
    </div>
  );
}

/**
 * How a service is delivered. The three states differ in fill as well as wording: solid runs on the platform,
 * outlined is done by engineers, dashed does not exist yet.
 */
export const AVAILABILITY = {
  IMPLEMENTED: {
    label: "On the platform",
    long: "Executed by the Natcadstudios platform",
    Icon: Cpu,
    cls: "bg-cyan text-white border-cyan [.theme-night_&]:bg-[#86c5ec] [.theme-night_&]:text-night [.theme-night_&]:border-[#86c5ec]",
  },
  MANUAL: {
    label: "Engineer-delivered",
    long: "Delivered by Natcadstudios engineers using external tools",
    Icon: Wrench,
    cls: "text-ink border-ink [.theme-night_&]:text-white [.theme-night_&]:border-white",
  },
  PLANNED: {
    label: "Planned",
    long: "Platform integration on the roadmap — not available yet",
    Icon: CalendarClock,
    cls: "text-ink-2 border-dashed border-ink-2 [.theme-night_&]:text-night-text [.theme-night_&]:border-night-mute",
  },
} as const;

export function availabilityOf(a: string) {
  return AVAILABILITY[a as keyof typeof AVAILABILITY] ?? AVAILABILITY.MANUAL;
}

export function AvailabilityTag({ availability, className }: { availability: string; className?: string }) {
  const a = availabilityOf(availability);
  return (
    <span title={a.long} className={cn("inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-[12.5px] font-medium leading-none", a.cls, className)}>
      <a.Icon className="size-3.5" aria-hidden />
      {a.label}
    </span>
  );
}

export function SolverDisclaimer({ className }: { className?: string }) {
  return (
    <p className={cn("text-[13px] leading-relaxed text-mist [.theme-night_&]:text-night-mute", className)}>
      Recorded solver output. Simulation supports engineering judgement; it is not safety certification.
    </p>
  );
}

export function BackLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex min-h-11 items-center gap-2 text-[13px] font-medium text-current lg:min-h-0", className)}>
      <ArrowLeft className="size-4 transition-transform duration-300 group-hover:-translate-x-1" aria-hidden />
      {children}
    </Link>
  );
}
