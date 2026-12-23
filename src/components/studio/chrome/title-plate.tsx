"use client";

import Link from "next/link";
import { ChevronsUpDown, ChevronLeft } from "lucide-react";
import { Glass } from "@/components/brand/glass";
import { DemoLabel } from "@/components/ui/status";
import type { RevisionDTO } from "@/lib/models/dto";

function RevisionSelect({ revisions, value, onChange }: { revisions: RevisionDTO[]; value: number | null; onChange: (r: number) => void }) {
  return (
    <span className="relative inline-flex items-center gap-1 rounded-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-studio-cyan">
      R{value}
      {revisions.length > 1 && <ChevronsUpDown className="size-3" aria-hidden />}
      <select aria-label="Revision" value={value ?? ""} onChange={(e) => onChange(Number(e.target.value))} disabled={revisions.length < 2} className="absolute -inset-y-3 -inset-x-2 opacity-0 cursor-pointer disabled:cursor-default [&>option]:text-black">
        {revisions.map((r) => (
          <option key={r.id} value={r.revision}>
            R{r.revision}
            {r.label ? ` · ${r.label}` : ""}
            {r.status !== "READY" ? ` (${r.status.toLowerCase()})` : ""}
          </option>
        ))}
      </select>
    </span>
  );
}

/** Model name, drawing number and revision. */
export function TitlePlate({ name, number, project, demo, revisions, revNum, onRevision }: { name: string; number: string | null; project: string | null; demo: boolean; revisions: RevisionDTO[]; revNum: number | null; onRevision: (r: number) => void }) {
  return (
    <Glass className="z-30 top-3 left-3 md:top-4 md:left-4 flex items-stretch max-w-[calc(100vw-172px)] md:max-w-[min(56vw,calc(100vw-330px))]">
      <Link href="/studio" aria-label="All models" title="All models" className="grid place-items-center w-12 md:w-[52px] shrink-0 rounded-l-[24px] hover:bg-studio-text/10 transition-colors">
        <ChevronLeft className="size-5" strokeWidth={1.7} aria-hidden />
      </Link>
      <div className="min-w-0 py-2.5 md:py-3 pr-5 md:pr-7">
        <h1 className="text-[19px] md:text-[clamp(24px,2.3vw,38px)] font-medium leading-[1.1] tracking-[-0.045em] line-clamp-2">{name}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[12px] leading-none text-studio-mute">
          {number && <span className="whitespace-nowrap">{number}</span>}
          {project && <span className="whitespace-nowrap">{project}</span>}
          {revisions.length > 0 && <RevisionSelect revisions={revisions} value={revNum} onChange={onRevision} />}
          {demo && <DemoLabel className="max-md:hidden" />}
        </p>
      </div>
    </Glass>
  );
}
