import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { PublicModel, PublicResult } from "@/components/site/data";
import type { MaterialPoint } from "@/components/site/inner/material-chart";
import { Action, BackLink, Disclosure, Prose, SolverDisclaimer } from "@/components/site/primitives";
import { Glass } from "@/components/brand/glass";
import { DemoLabel } from "@/components/ui/status";
import { cn } from "@/components/ui/cn";
import { model } from "@/content/models";

export type Sector = {
  slug: string; name: string; summary: string; body: string; useCases: string[]; simulationTypes: string[]; workflow: string[];
  projects: { slug: string; title: string; designation: string }[];
  /** Real solver result for the sector's public demonstration part, when one exists. */
  field: { model: PublicModel; result: PublicResult; fileId: string } | null;
  materials: MaterialPoint[];
};

export const X = "px-5 sm:px-8 lg:px-10";
export const H2 = "text-[clamp(2.4rem,5.2vw,5.6rem)] font-medium leading-[0.92] tracking-[-0.055em]";

/** Page headline block. The name breaks before its ampersand. */
export function Opening({ s, className, title }: { s: Sector; className?: string; title?: string }) {
  const i = s.name.indexOf(" & ");
  const lines = i < 0 ? [s.name] : [s.name.slice(0, i), s.name.slice(i + 1)];
  return (
    <div className={className}>
      <BackLink href="/industries" className="mb-4">Industries</BackLink>
      <h1 className={cn("font-medium leading-[0.86] tracking-[-0.062em]", title ?? "text-[clamp(3rem,8.4vw,9.6rem)]")}>{lines.map((l) => <span key={l} className="block">{l} </span>)}</h1>
    </div>
  );
}

/** Summary and next step, on glass, for the foot of an opening. */
export function Lead({ s, className }: { s: Sector; className?: string }) {
  return (
    <Glass className={cn("max-w-[460px] p-6 [--r-glass:28px] lg:p-7", className)}>
      <p className="text-[17px] font-medium leading-[1.35] tracking-[-0.015em]">{s.summary}</p>
      <div className="mt-6"><Action href="/commission">Submit a brief</Action></div>
    </Glass>
  );
}

/** Short caption over a backdrop: a name, then at most one fact. */
export function Caption({ title, children, code, className }: { title: string; children?: React.ReactNode; code?: string; className?: string }) {
  return (
    <Glass className={cn("max-w-[400px] p-6 lg:p-7", className)}>
      {code && <p className="mb-2 font-mono text-[12.5px] opacity-80">{code}</p>}
      <h2 className="text-[clamp(1.8rem,2.9vw,3rem)] font-medium leading-[0.96] tracking-[-0.05em]">{title}</h2>
      {children && <div className="mt-3 text-[15px] leading-[1.45]">{children}</div>}
    </Glass>
  );
}

export function PartCaption({ slug, className, children }: { slug: string; className?: string; children?: React.ReactNode }) {
  const m = model(slug);
  return <Caption title={m.name} code={m.partNumber} className={className}>{children}</Caption>;
}

/** The recorded result behind a solver-field backdrop, with the facts needed to judge it. */
export function FieldCaption({ f, title, className }: { f: NonNullable<Sector["field"]>; title: string; className?: string }) {
  const r = f.result;
  const n = (v: number, d = 3) => String(Number(v.toPrecision(d)));
  const rows: [string, string][] = [];
  if (r.maxVonMisesMpa != null) rows.push(["Max. von Mises", `${n(r.maxVonMisesMpa)} MPa`]);
  if (r.maxDisplacementMm != null) rows.push(["Max. displacement", `${n(r.maxDisplacementMm)} mm`]);
  if (typeof r.metrics.max_temperature_c === "number") rows.push(["Max. temperature", `${n(r.metrics.max_temperature_c, 4)} °C`]);
  if (typeof r.metrics.min_temperature_c === "number") rows.push(["Min. temperature", `${n(r.metrics.min_temperature_c, 4)} °C`]);
  if (r.materialName) rows.push(["Material", r.materialName]);
  rows.push(["Study", r.studyName]);
  return (
    <Glass className={cn("w-full max-w-[430px] p-6 lg:p-7", className)}>
      <h2 className="text-[clamp(1.8rem,2.9vw,3rem)] font-medium leading-[0.96] tracking-[-0.05em]">{title}</h2>
      <DemoLabel kind="SYNTHETIC_DEMO" className="mt-4" />
      <dl className="mt-2 text-[14px]">{rows.map(([k, v]) => <div key={k} className="grid grid-cols-[8.5rem_1fr] gap-3 border-t border-current/20 py-2"><dt>{k}</dt><dd className="font-mono text-[13px]">{v}</dd></div>)}</dl>
      <SolverDisclaimer className="mt-3 !text-current" />
    </Glass>
  );
}

export function classify(list: string[]) {
  const platform: string[] = [], people: string[] = [];
  for (const raw of list) {
    const m = raw.match(/^(.*?)\s*\((platform|engineer-delivered)(?:;\s*([^)]*))?\)\s*$/);
    if (!m) (/on the platform/.test(raw) ? platform : people).push(raw);
    else (m[2] === "platform" ? platform : people).push(m[3] ? `${m[1]} (${m[3]})` : m[1]);
  }
  return { platform, people };
}

function Analysis({ types }: { types: string[] }) {
  const { platform, people } = classify(types);
  return (
    <div className="grid gap-8 text-[16px] sm:grid-cols-2">
      {([["On the platform", platform], ["Engineer-delivered", people]] as const).map(([t, items]) => items.length > 0 && (
        <div key={t}><h3 className="mb-2 text-[14px] font-semibold text-ink [.theme-night_&]:text-white">{t}</h3><ul>{items.map((x) => <li key={x} className="border-t border-line py-2.5 leading-[1.4] text-ink-2 [.theme-night_&]:border-night-line [.theme-night_&]:text-night-text/85">{x}</li>)}</ul></div>
      ))}
    </div>
  );
}

/**
 * The reference part of a sector page: applications in view, everything else behind disclosures. `flip` and `night`
 * place it differently against each page's backdrop.
 */
export function Reference({ s, title = "What we design", flip, night, className }: { s: Sector; title?: string; flip?: boolean; night?: boolean; className?: string }) {
  return (
    <section data-header-theme={night ? "dark" : "light"} className={cn("bleed relative", night ? "theme-night" : "bg-paper", className)}>
      <div className={cn(X, "grid gap-x-8 gap-y-14 py-16 lg:grid-cols-12 lg:py-28")}>
        <div className={cn("lg:col-span-5", flip && "lg:order-2 lg:col-start-8")}>
          <h2 className={cn(H2, night ? "text-white" : "text-ink")}>{title}</h2>
          <Prose text={s.body} className="mt-8 !max-w-[48ch] !text-[17px]" />
          {s.projects.length > 0 && (
            <ul className="mt-10 hidden lg:block">
              {s.projects.slice(0, 4).map((p) => (
                <li key={p.slug}><Link href={`/work/${p.slug}`} className={cn("group flex min-h-11 items-center gap-2 text-[15px] font-medium underline-offset-4 hover:underline", night ? "text-white" : "text-cyan")}>{p.title}<ArrowUpRight className="size-4 transition-transform duration-300 group-hover:rotate-45" aria-hidden /></Link></li>
              ))}
            </ul>
          )}
        </div>
        <div className={cn("lg:col-span-6", flip ? "lg:order-1" : "lg:col-start-7")}>
          <ul className="mb-12">{s.useCases.map((u) => <li key={u} className={cn("border-t py-3.5 text-[clamp(1.1rem,1.5vw,1.4rem)] font-medium leading-[1.2] tracking-[-0.025em]", night ? "border-white/20 text-white" : "border-ink/20 text-ink")}>{u}</li>)}</ul>
          {s.simulationTypes.length > 0 && <Disclosure title="Analysis available" open><Analysis types={s.simulationTypes} /></Disclosure>}
          {s.workflow.length > 0 && <Disclosure title="How we deliver this"><ol className="max-w-[64ch] text-[16px] leading-[1.5]">{s.workflow.map((w, i) => <li key={w} className="grid grid-cols-[2rem_1fr] border-t border-line py-2.5 text-ink-2 [.theme-night_&]:border-night-line [.theme-night_&]:text-night-text/85"><span className="font-mono text-[13px] leading-[1.8]">{i + 1}</span>{w}</li>)}</ol></Disclosure>}
        </div>
      </div>
    </section>
  );
}
