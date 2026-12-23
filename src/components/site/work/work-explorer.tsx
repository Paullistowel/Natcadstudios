"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUpRight, Search, X } from "lucide-react";
import { DISCIPLINES, INDUSTRIES, PROJECT_TYPES, DESIGNATION, industryName } from "@/lib/taxonomy";
import { DemoLabel } from "@/components/ui/status";
import { Still } from "@/components/brand/film-loop";
import { Glass } from "@/components/brand/glass";
import { Part } from "@/components/site/inner/part";
import { Plates } from "@/components/site/inner/plates";
import { Beat, Hero, Scene } from "@/components/site/inner/scene";
import { isHelicopter, projectModel } from "./figure";

export type WorkItem = {
  slug: string; title: string; summary: string; industry: string; disciplines: string[]; projectTypes: string[]; designation: string; modelSlug: string | null;
};
export type WorkFilters = { q: string; industry: string; discipline: string; type: string };

const typeLabel = (k: string) => PROJECT_TYPES.find((t) => t.key === k)?.label ?? k;

export function filterWork(items: WorkItem[], f: WorkFilters) {
  const q = f.q.trim().toLowerCase();
  return items.filter((p) => {
    if (f.industry && p.industry !== f.industry) return false;
    if (f.discipline && !p.disciplines.includes(f.discipline)) return false;
    if (f.type && !p.projectTypes.includes(f.type)) return false;
    if (q) {
      const hay = [p.title, p.summary, industryName(p.industry), ...p.disciplines, ...p.projectTypes.map(typeLabel)].join(" ").toLowerCase();
      return q.split(/\s+/).every((t) => hay.includes(t));
    }
    return true;
  });
}

const GROUNDS = ["bg-[#8fb0c3]", "bg-[#d3dee5]", "bg-[#1b4c69]", "bg-[#b9cad6]", "bg-[#7f9cad]", "bg-[#123247]"];

const Designation = ({ p }: { p: WorkItem }) => (p.designation === "SYNTHETIC_DEMO" ? <DemoLabel kind={p.designation} /> : <>{DESIGNATION[p.designation as keyof typeof DESIGNATION] ?? p.designation}</>);

function figureOf(p: WorkItem, first: boolean) {
  if (isHelicopter(p.slug)) return <Still id="helipad-front" priority={first} className="object-[50%_60%]" />;
  const m = projectModel(p.slug, p.modelSlug)!;
  return <div className="absolute inset-0 grid place-items-center max-lg:pb-[30svh] lg:left-[32%]"><Part slug={m.slug} priority={first} eager className="max-h-[52svh] w-auto max-w-[90%] object-contain lg:max-h-[80svh]" sizes="(min-width: 1024px) 62vw, 90vw" /></div>;
}

function Select({ id, label, all, value, options, onChange }: { id: string; label: string; all: string; value: string; options: [string, string, number][]; onChange: (v: string) => void }) {
  return (
    <div className="border-t border-current/20">
      <label htmlFor={id} className="sr-only">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="h-12 w-full cursor-pointer bg-transparent text-[16px] font-medium [&>option]:text-ink">
        <option value="">{all}</option>
        {options.map(([v, l, n]) => <option key={v} value={v} disabled={n === 0 && v !== value}>{l} ({n})</option>)}
      </select>
    </div>
  );
}

export function WorkExplorer({ items, initial }: { items: WorkItem[]; initial: WorkFilters }) {
  const [f, setF] = useState<WorkFilters>(initial);
  const q = useDeferredValue(f.q);
  const results = useMemo(() => filterWork(items, { ...f, q }), [items, f, q]);
  const active = Boolean(f.q || f.industry || f.discipline || f.type);
  const update = (patch: Partial<WorkFilters>) => setF((s) => ({ ...s, ...patch }));

  // Keep filter state in the URL (shareable, back-button friendly) without a server round trip.
  useEffect(() => {
    const t = setTimeout(() => {
      const params = new URLSearchParams();
      for (const k of ["q", "industry", "discipline", "type"] as const) if (f[k].trim()) params.set(k, f[k].trim());
      const url = params.size ? `/work?${params}` : "/work";
      if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url);
    }, 200);
    return () => clearTimeout(t);
  }, [f]);

  // Faceted counts: how many projects each option would show, given the other active filters.
  const facet = (k: keyof WorkFilters, v: string) => filterWork(items, { ...f, q, [k]: v }).length;
  const plates = results.filter((p) => isHelicopter(p.slug) || projectModel(p.slug, p.modelSlug));
  const rows = results.filter((p) => !plates.includes(p));

  return (
    <>
      <Scene className="[--glass-fill:rgb(10_18_26/0.7)]" backdrop={<div className="absolute inset-0" style={{ transform: "scale(calc(1.02 + var(--p) * 0.14))" }}><Still id="cockpit-close" priority /><div className="absolute inset-0 bg-night/35" /></div>}>
        <Hero layout="base">
          <h1 className="text-[clamp(5.4rem,20vw,24rem)] font-medium leading-[0.76] tracking-[-0.075em] text-white">Work</h1>
          <Glass className="w-full max-w-[440px] p-6">
            <div className="relative">
              <label htmlFor="f-q" className="sr-only">Search projects</label>
              <input id="f-q" type="search" value={f.q} onChange={(e) => update({ q: e.target.value })} placeholder="Search projects" className="h-12 w-full bg-transparent pr-9 text-[18px] font-medium placeholder:text-current placeholder:opacity-80" />
              <Search className="pointer-events-none absolute right-1 top-3.5 size-5" aria-hidden />
            </div>
            <Select id="f-industry" label="Industry" all="All industries" value={f.industry} onChange={(v) => update({ industry: v })} options={INDUSTRIES.filter((i) => items.some((p) => p.industry === i.slug) || f.industry === i.slug).map((i) => [i.slug, i.name, facet("industry", i.slug)])} />
            <Select id="f-discipline" label="Discipline" all="All disciplines" value={f.discipline} onChange={(v) => update({ discipline: v })} options={DISCIPLINES.map((d) => [d, d, facet("discipline", d)])} />
            <Select id="f-type" label="Project type" all="All project types" value={f.type} onChange={(v) => update({ type: v })} options={PROJECT_TYPES.filter((t) => items.some((p) => p.projectTypes.includes(t.key)) || f.type === t.key).map((t) => [t.key, t.label, facet("type", t.key)])} />
            <div className="flex min-h-12 items-center justify-between gap-4 border-t border-current/20 pt-3 text-[15px]">
              <a href="#results" className="inline-flex min-h-11 items-center gap-2 font-medium underline-offset-4 hover:underline"><span aria-live="polite">{results.length} {results.length === 1 ? "project" : "projects"}</span><ArrowDown className="size-4" aria-hidden /></a>
              {active && <button type="button" onClick={() => update({ q: "", industry: "", discipline: "", type: "" })} className="inline-flex min-h-11 items-center gap-1.5 underline-offset-4 hover:underline"><X className="size-4" aria-hidden /> Clear</button>}
            </div>
          </Glass>
        </Hero>
      </Scene>

      <div id="results">
        {results.length === 0 && (
          <div className="px-5 py-28 sm:px-8 lg:px-10 lg:py-44">
            <p className="max-w-[14ch] text-[clamp(2.4rem,5.2vw,5.6rem)] font-medium leading-[0.92] tracking-[-0.055em] text-ink">No matching projects</p>
            <p className="mt-6 text-[16px] text-ink-2">Clear a filter, or <Link href="/commission" className="text-cyan underline underline-offset-4">submit your own brief</Link>.</p>
          </div>
        )}

        {plates.length > 0 && (
          <Scene key={plates.map((p) => p.slug).join()} dark={false} ground="bg-[#8fb0c3]" rest={0} className="[--glass-fill:rgb(255_255_255/0.76)]" backdrop={<Plates items={plates.map((p, i) => ({ key: p.slug, ground: isHelicopter(p.slug) ? "bg-night" : GROUNDS[i % GROUNDS.length], node: figureOf(p, i === 0) }))} />}>
            {plates.map((p, i) => (
              <Beat key={p.slug} at={i % 2 ? "cl" : "bl"}>
                <Link href={`/work/${p.slug}`} className="group block w-full max-w-[460px]">
                  <Glass className="p-6 lg:p-7">
                    <h2 className="flex items-start justify-between gap-5 text-[clamp(2.1rem,3.7vw,4rem)] font-medium leading-[0.92] tracking-[-0.055em]">{p.title}<ArrowUpRight className="mt-1 size-7 shrink-0 transition-transform duration-300 group-hover:rotate-45" strokeWidth={1.5} aria-hidden /></h2>
                    <p className="mt-4 text-[15px]">{industryName(p.industry)}</p>
                  </Glass>
                </Link>
              </Beat>
            ))}
          </Scene>
        )}

        {rows.length > 0 && (
          <section className="relative grid gap-x-8 gap-y-10 bg-paper px-5 py-16 sm:px-8 lg:grid-cols-12 lg:px-10 lg:py-28" aria-labelledby="demos">
            <h2 id="demos" className="text-[clamp(2.4rem,5.2vw,5.6rem)] font-medium leading-[0.92] tracking-[-0.055em] text-ink lg:col-span-5">Platform studies</h2>
            <ul className="lg:col-span-7">
              {rows.map((p) => (
                <li key={p.slug} className="border-t border-ink/20 last:border-b">
                  <Link href={`/work/${p.slug}`} className="group flex items-center justify-between gap-5 py-4">
                    <span><span className="block text-[clamp(1.25rem,1.9vw,1.9rem)] font-medium leading-[1.1] tracking-[-0.04em] text-ink">{p.title}</span><span className="mt-1.5 block text-[13px]"><Designation p={p} /></span></span>
                    <ArrowUpRight className="size-5 shrink-0 text-cyan transition-transform duration-300 group-hover:rotate-45" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
