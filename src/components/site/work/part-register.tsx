"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { MODELS, type ModelGroup } from "@/content/models";
import { LivePart } from "@/components/site/inner/live";
import { cn } from "@/components/ui/cn";

const GROUPS: { key: ModelGroup; label: string }[] = [
  { key: "rotor", label: "Rotor systems" }, { key: "transmission", label: "Transmission" }, { key: "propulsion", label: "Propulsion" }, { key: "airframe", label: "Airframe" },
];
const PARTS = MODELS.filter((m) => m.partNumber);

/** The aircraft's drawing register. Choosing a line puts that component, live, on the plate beside it. */
export function PartRegister({ inStudio }: { inStudio: string[] }) {
  const [slug, setSlug] = useState("main-gearbox");
  const [group, setGroup] = useState<ModelGroup>("transmission");
  const m = PARTS.find((p) => p.slug === slug)!;
  const list = PARTS.filter((p) => p.group === group);
  return (
    <div className="grid lg:h-[92svh] lg:min-h-[640px] lg:grid-cols-12">
      <div className="flex min-h-0 flex-col px-5 pb-8 pt-8 sm:px-8 max-lg:order-2 lg:col-span-5 lg:px-10 lg:pt-10">
        <div role="group" aria-label="System" className="flex flex-wrap">
          {GROUPS.map((g) => (
            <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => { setGroup(g.key); setSlug(PARTS.find((p) => p.group === g.key)!.slug); }} className={cn("-ml-px -mt-px h-11 rounded-full border border-ink/30 px-4 text-[13px] font-medium transition-colors duration-200 lg:h-9", group === g.key ? "border-cyan bg-cyan text-white" : "text-ink hover:bg-pearl")}>{g.label}</button>
          ))}
        </div>
        <ul className="mt-6 min-h-0 flex-1 overflow-y-auto border-b border-ink max-lg:max-h-[420px]" tabIndex={0} aria-label="Components">
          {list.map((p) => (
            <li key={p.slug} className="border-t border-ink/20">
              <button type="button" aria-pressed={p.slug === slug} onClick={() => setSlug(p.slug)} className={cn("grid min-h-11 w-full grid-cols-[7.5rem_1fr] items-baseline gap-3 px-2 py-2.5 text-left text-[15px] transition-colors duration-150", p.slug === slug ? "bg-cyan text-white" : "text-ink hover:bg-pearl")}>
                <span className={cn("font-mono text-[12px]", p.slug === slug ? "text-white/75" : "text-mist")}>{p.partNumber}</span>
                <span className={p.kind === "subassembly" ? "font-semibold" : ""}>{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[13px] text-mist">Assemblies in bold. {PARTS.length} released models in total.</p>
      </div>
      <div className="theme-night relative flex flex-col lg:col-span-7" data-header-theme="dark">
        <LivePart key={m.slug} src={m.draco} dark label={`${m.name}, interactive 3D model`} className="h-[96vw] max-h-[560px] lg:h-auto lg:max-h-none lg:flex-1" />
        <div aria-live="polite" className="grid gap-5 px-5 pb-8 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-end lg:px-9">
          <div><p className="font-mono text-[13px] text-night-mute">{m.partNumber}</p><p className="mt-1 text-[clamp(1.8rem,3vw,3.2rem)] font-medium leading-[0.95] tracking-[-0.05em] text-white">{m.name}</p><p className="mt-3 max-w-[52ch] text-[14px] leading-[1.5] text-night-text/85">{m.description}</p></div>
          <div className="text-[13px] text-night-text/85"><p className="font-mono">{m.sizeMm.map((n) => Math.round(n).toLocaleString("en-GB")).join(" × ")} mm</p>{m.kind === "subassembly" && <p className="font-mono">{m.parts} components</p>}{inStudio.includes(m.slug) && <Link href={`/studio/${m.slug}`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-medium text-white underline underline-offset-4 lg:min-h-0">Open in Studio <ArrowUpRight className="size-4" aria-hidden /></Link>}</div>
        </div>
      </div>
    </div>
  );
}
