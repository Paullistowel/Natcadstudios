"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Search, UserRound, X } from "lucide-react";
import { Glass } from "@/components/brand/glass";
import { cn } from "@/components/ui/cn";
import { Logo } from "@/components/ui/logo";
import { DemoLabel, StatusBadge } from "@/components/ui/status";
import { fmtNum } from "@/lib/models/types";
import type { ModelGroup } from "@/content/models";
import { BboxSchematic } from "./bbox-schematic";
import { ThemeButton } from "./chrome/utility-dock";

export type Solved = { type: string; jobId: string; value: number | null };
export type IndexModel = {
  slug: string;
  name: string;
  number: string | null;
  group: ModelGroup | null;
  /** Whole assemblies lead their group. */
  lead: boolean;
  render: { src: string; srcSet: string; small: string; width: number; height: number } | null;
  size: [number, number, number] | null;
  status: string | null;
  project: string | null;
  demo: boolean;
  solved: Solved[];
};

const GROUPS: { key: ModelGroup | "other"; title: string }[] = [
  { key: "rotor", title: "Rotor" },
  { key: "transmission", title: "Transmission" },
  { key: "propulsion", title: "Propulsion" },
  { key: "airframe", title: "Airframe" },
  { key: "component", title: "Components" },
  { key: "medical", title: "Medical" },
  { key: "mechanism", title: "Mechanisms" },
  { key: "other", title: "More models" },
];

const RESULT: Record<string, { label: string; unit: string }> = {
  STATIC_STRUCTURAL: { label: "Peak stress", unit: "MPa" },
  THERMAL_STEADY: { label: "Peak temperature", unit: "°C" },
  MODAL: { label: "First frequency", unit: "Hz" },
};

/** Writes the section's scroll progress (0 entering, 1 leaving) to `--p`. Left at the resting value under reduced motion. */
function useScrollProgress<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const run = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > window.innerHeight + 100) return;
      el.style.setProperty("--p", Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight + r.height))).toFixed(4));
    };
    const on = () => (raf ||= requestAnimationFrame(run));
    run();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, []);
  return ref;
}

/** The model's render, or a scale drawing of its bounding box when there is no render (or it fails to load). */
function Picture({ m, className, eager, sizes }: { m: IndexModel; className?: string; eager?: boolean; sizes: string }) {
  const [failed, setFailed] = useState(false);
  if (!m.render || failed) return <BboxSchematic size={m.size} className={cn("text-studio-metal", className)} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP with its own srcset
    <img src={m.render.small} srcSet={m.render.srcSet} sizes={sizes} width={m.render.width} height={m.render.height} alt="" loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)} className={cn("object-contain", className)} />
  );
}

function Row({ m, active, onActive }: { m: IndexModel; active?: boolean; onActive?: () => void }) {
  return (
    <li>
      <Link
        href={`/studio/${m.slug}`}
        onPointerEnter={(e) => e.pointerType === "mouse" && onActive?.()}
        onFocus={onActive}
        className={cn("group flex items-center gap-3.5 rounded-[16px] pl-2 pr-3.5 py-1.5 min-h-14 transition-colors duration-150", active ? "bg-studio-cyan/20" : "hover:bg-studio-text/[0.07]")}
      >
        <span className="size-11 shrink-0 grid place-items-center"><Picture m={m} sizes="44px" className="max-h-11 max-w-11 w-auto h-auto" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-medium leading-tight tracking-[-0.01em] text-studio-text">{m.name}</span>
          {(m.number ?? m.project) && <span className="mt-1 block font-mono text-[12px] leading-none text-studio-mute">{m.number ?? m.project}</span>}
        </span>
        {m.status && m.status !== "READY" && <StatusBadge status={m.status} />}
        <ArrowUpRight className="size-4 shrink-0 text-studio-mute group-hover:text-studio-text" aria-hidden />
      </Link>
    </li>
  );
}

/** One group: a tinted hall, its lead machine at full size drifting with scroll, and the names on glass beside it. */
function Hall({ id, title, models, tone, flip, first }: { id: string; title: string; models: IndexModel[]; tone: number; flip: boolean; first: boolean }) {
  const ref = useScrollProgress<HTMLElement>();
  const [slug, setSlug] = useState(models[0].slug);
  const shown = models.find((m) => m.slug === slug) ?? models[0];
  return (
    <section ref={ref} id={id} aria-labelledby={`${id}-title`} data-tone={tone} className="st-hall relative md:h-[165svh]">
      <div className="relative md:sticky md:top-0 md:h-svh md:overflow-hidden max-md:pt-24 max-md:pb-10">
        <h2 id={`${id}-title`} className={cn("st-hall-title px-5 md:px-0 md:absolute md:top-[13svh] text-[clamp(56px,11.4vw,220px)] font-medium leading-[0.86] tracking-[-0.062em] text-studio-text", flip ? "md:right-10 md:text-right" : "md:left-10")}>{title}</h2>
        <Link href={`/studio/${shown.slug}`} tabIndex={-1} aria-hidden className={cn("st-hall-machine block max-md:h-[42svh] max-md:my-2 md:absolute md:top-[21svh] md:bottom-[5svh]", flip ? "md:left-[4vw] md:right-[34vw]" : "md:right-[4vw] md:left-[34vw]")}>
          <span key={shown.slug} className="st-swap relative block h-full">
            <Picture m={shown} eager={first} sizes="(max-width: 767px) 100vw, 62vw" className="absolute inset-0 h-full w-full" />
          </span>
        </Link>
        <Glass className={cn("st-index-glass max-md:!relative max-md:mx-3 md:bottom-10 md:w-[340px] md:max-h-[52svh] flex flex-col overflow-hidden", flip ? "md:right-10" : "md:left-10")}>
          <ul className="p-2 overflow-y-auto overscroll-contain md:overscroll-auto">
            {models.map((m) => <Row key={m.slug} m={m} active={models.length > 1 && m.slug === shown.slug} onActive={() => setSlug(m.slug)} />)}
          </ul>
        </Glass>
      </div>
    </section>
  );
}

function List({ id, title, models, empty }: { id: string; title: string; models: IndexModel[]; empty: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="bg-studio-bg px-3 md:px-10 py-20 md:py-28">
      <h2 id={`${id}-title`} className="px-2 text-[clamp(38px,6vw,96px)] font-medium leading-[0.9] tracking-[-0.055em]">{title}</h2>
      {models.length === 0 ? (
        <p className="mt-6 px-2 text-[15px] text-studio-mute">{empty}</p>
      ) : (
        <ul className="mt-10 grid md:grid-cols-2 xl:grid-cols-3 gap-x-6">{models.map((m) => <Row key={m.slug} m={m} />)}</ul>
      )}
    </section>
  );
}

/** Solved studies, each with the solver's own headline value. */
function Studies({ models }: { models: IndexModel[] }) {
  return (
    <section id="studies" aria-labelledby="studies-title" className="bg-studio-panel px-5 md:px-10 py-20 md:py-28">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 id="studies-title" className="text-[clamp(38px,6vw,96px)] font-medium leading-[0.9] tracking-[-0.055em]">Solved studies</h2>
        <p className="text-[13px] text-studio-mute">Simulation only. Not a safety certification.</p>
      </div>
      <ul className="mt-12">
        {models.map((m) => (
          <li key={m.slug} className="group border-t border-studio-line py-4 grid grid-cols-[72px_1fr] md:grid-cols-[120px_minmax(0,1fr)_auto] items-center gap-x-5 md:gap-x-8 gap-y-3">
            <Picture m={m} sizes="120px" className="w-full h-16 md:h-20" />
            <div className="min-w-0">
              <Link href={`/studio/${m.slug}`} className="text-[20px] md:text-[26px] font-medium leading-tight tracking-[-0.035em] hover:text-studio-cyan transition-colors">{m.name}</Link>
              {m.demo && <DemoLabel className="mt-1.5 !flex" />}
            </div>
            <div className="max-md:col-span-2 flex flex-wrap gap-2 md:justify-end">
              {m.solved.map((s) => {
                const r = RESULT[s.type];
                return (
                  <Link key={s.jobId} href={`/studio/${m.slug}?mode=RESULTS&job=${s.jobId}`} className="max-md:flex-1 min-w-[150px] rounded-[16px] bg-studio-raised px-4 py-2.5 hover:bg-studio-cyan hover:text-studio-bg transition-colors duration-150">
                    <span className="block text-[12px] opacity-75">{r?.label ?? s.type}</span>
                    <span className="mt-0.5 block font-mono text-[17px] leading-tight">{fmtNum(s.value, 4)} <span className="text-[12.5px] opacity-75">{r?.unit}</span></span>
                  </Link>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function StudioIndexView({ models, own, client }: { models: IndexModel[]; own: IndexModel[] | null; client: boolean }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const solved = useMemo(() => models.filter((m) => m.solved.length > 0), [models]);
  const halls = useMemo(
    () =>
      GROUPS.map((g) => ({ ...g, models: models.filter((m) => m.solved.length === 0 && (m.group ?? "other") === g.key).sort((a, b) => Number(b.lead) - Number(a.lead) || (a.number ?? a.name).localeCompare(b.number ?? b.name)) })).filter((g) => g.models.length > 0),
    [models],
  );
  const found = useMemo(() => (q ? [...(own ?? []), ...models].filter((m) => `${m.name} ${m.number ?? ""} ${m.project ?? ""} ${m.group ?? ""}`.toLowerCase().includes(q)) : []), [q, models, own]);
  const nav = [...halls.map((h) => ({ id: h.key, title: h.title })), ...(solved.length ? [{ id: "studies", title: "Studies" }] : []), ...(own ? [{ id: "yours", title: client ? "Your models" : "Workspace" }] : [])];

  return (
    <div className="st-index">
      <Glass className="st-index-glass !fixed z-50 top-3 inset-x-3 md:top-4 md:inset-x-4 h-[60px] pl-5 pr-2 flex items-center gap-3 [--r-glass:30px]">
        <Logo tone="studio" />
        <nav aria-label="Model groups" className="hidden min-[1180px]:flex ml-4 min-w-0">
          {nav.map((n) => (
            <a key={n.id} href={`#${n.id}`} onClick={() => setQuery("")} className="px-3 h-9 inline-flex items-center rounded-full text-[13px] font-medium text-studio-text hover:bg-studio-text/10 transition-colors whitespace-nowrap">{n.title}</a>
          ))}
        </nav>
        <label className="ml-auto flex items-center gap-2 h-10 rounded-full bg-studio-text/[0.08] px-3.5 min-w-0 md:w-[230px] focus-within:outline-2 focus-within:outline-studio-cyan">
          <Search className="size-4 shrink-0 text-studio-mute" aria-hidden />
          <input type="text" role="searchbox" aria-label="Find a model" placeholder="Find" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQuery("")} className="min-w-0 w-full bg-transparent text-[14px] placeholder:text-studio-mute outline-none focus-visible:outline-none" />
          {query && <button type="button" aria-label="Clear" onClick={() => setQuery("")}><X className="size-4" aria-hidden /></button>}
        </label>
        <div className="flex">
          <ThemeButton />
          <Link href={own ? "/app" : "/login?next=/studio"} aria-label={own ? "Workspace" : "Sign in"} title={own ? "Workspace" : "Sign in"} className="grid place-items-center size-9 max-md:size-11 rounded-full hover:bg-studio-text/10">
            <UserRound className="size-[18px]" strokeWidth={1.6} aria-hidden />
          </Link>
        </div>
      </Glass>

      <main id="main">
        <h1 className="sr-only">3D Studio</h1>
        {q ? (
          <section aria-live="polite" className="min-h-svh px-3 md:px-10 pt-32 pb-20">
            <h2 className="px-2 text-[clamp(38px,6vw,96px)] font-medium leading-[0.9] tracking-[-0.055em]">{found.length ? `${found.length} found` : "No match"}</h2>
            <ul className="mt-10 grid md:grid-cols-2 xl:grid-cols-3 gap-x-6">{found.map((m) => <Row key={m.slug} m={m} />)}</ul>
          </section>
        ) : (
          <>
            {models.length === 0 && <p className="min-h-svh grid place-items-center text-[17px] text-studio-mute">No public models yet.</p>}
            {halls.map((h, i) => <Hall key={h.key} id={h.key} title={h.title} models={h.models} tone={i % 4} flip={i % 2 === 1} first={i === 0} />)}
            {solved.length > 0 && <Studies models={solved} />}
            {own && <List id="yours" title={client ? "Your models" : "Workspace"} models={own} empty={client ? "Nothing shared with you yet." : "No project models yet."} />}
          </>
        )}
      </main>
    </div>
  );
}
