import Image from "next/image";
import { still, type StillId } from "@/content/film";
import { render } from "@/content/models";
import { cn } from "@/components/ui/cn";
import { Breadcrumbs, gutter, type Crumb } from "./ui";

export type Backdrop = { still: StillId } | { model: string };
export type KeyFigure = { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: "bad" | "warn" };

/** Full-width picture behind the top of the page. It runs under the navigation rail and is decorative. */
function BackdropLayer({ backdrop }: { backdrop: Backdrop }) {
  const src = "still" in backdrop ? still(backdrop.still) : render(backdrop.model, "macro");
  return (
    <div aria-hidden className="ws-backdrop overflow-hidden bg-night">
      <Image src={src} alt="" fill priority sizes="100vw" className="ws-drift object-cover object-[60%_45%]" />
      {/* Reading scrim: keeps white text above 4.5:1 on the brightest frame. */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(10_17_24/0.66),rgb(10_17_24/0.34)_50%,rgb(10_17_24/0.55))]" />
    </div>
  );
}

/** Row of key figures on one glass panel. */
export function KeyFigures({ items }: { items: KeyFigure[] }) {
  return (
    <dl className="glass ws-glass theme-dark grid grid-cols-2 gap-y-5 px-5 py-5 [--glass-fill:rgb(11_21_31/0.55)] [--r-glass:22px] sm:px-7 md:grid-flow-col md:auto-cols-fr md:grid-cols-none">
      {items.map((i) => (
        <div key={i.label} className="min-w-0 pr-4">
          <dt className="text-[12.5px] text-studio-mute">{i.label}</dt>
          <dd className={cn("mt-1.5 text-[30px] font-medium leading-none tabular-nums tracking-[-0.045em] sm:text-[38px]", i.tone === "bad" ? "text-bad" : i.tone === "warn" ? "text-warn" : "text-white")}>
            {i.value}
            {i.note && <span className="ml-2 text-[13px] tracking-normal text-studio-mute">{i.note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Header over a backdrop: breadcrumb, title, key figures. The plates below overlap its lower edge. */
export function Hero({ backdrop, crumbs, title, meta, actions, figures, children, compact = false }: { backdrop: Backdrop; crumbs: Crumb[]; title: React.ReactNode; meta?: React.ReactNode; actions?: React.ReactNode; figures?: KeyFigure[]; children?: React.ReactNode; compact?: boolean }) {
  return (
    <header className={cn("theme-dark relative text-studio-text", gutter, compact ? "pb-7" : "pb-8")}>
      <BackdropLayer backdrop={backdrop} />
      <div className="relative pt-4 lg:pt-6">
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-3 [--s-mute:#d3dee7]">
          <Breadcrumbs items={crumbs} />
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        <div className={cn("flex flex-wrap items-end justify-between gap-x-10 gap-y-4", compact ? "mt-8" : "mt-14 lg:mt-24")}>
          <h1 className={cn("max-w-4xl text-balance font-medium leading-[0.95] tracking-[-0.05em] text-white", compact ? "text-[clamp(2rem,3.6vw,3.25rem)]" : "text-[clamp(2.5rem,5.6vw,5rem)]")}>{title}</h1>
          {meta && <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pb-1.5 text-[13.5px] text-white">{meta}</div>}
        </div>
        {figures && <div className="mt-8"><KeyFigures items={figures} /></div>}
        {children}
      </div>
    </header>
  );
}
