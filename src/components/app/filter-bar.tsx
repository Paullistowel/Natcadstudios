"use client";

import Link from "next/link";
import { Children, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { act } from "./ui";

/** GET filter form. On small screens only the first field shows until the rest are opened. */
export function FilterBar({ children, clearHref, active, label = "Filter records", hidden }: { children: React.ReactNode; clearHref: string; active: boolean; label?: string; hidden?: Record<string, string | undefined> }) {
  const [open, setOpen] = useState(active);
  const fields = Children.toArray(children);
  return (
    <form role="search" aria-label={label} className="grid grid-cols-2 items-end gap-x-3 gap-y-4 md:flex md:flex-wrap">
      {Object.entries(hidden ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      {fields.map((f, i) => (i === 0 ? f : <div key={i} className={cn("min-w-0 md:contents", !open && "max-md:hidden")}>{f}</div>))}
      <div className="col-span-2 flex items-center gap-4">
        <button type="submit" className="h-9 rounded-full border border-studio-metal px-4 text-[13px] font-medium text-studio-text transition-colors hover:border-studio-cyan hover:text-studio-cyan max-md:h-11">Apply</button>
        {fields.length > 1 && <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={cn(act, "md:hidden")}><SlidersHorizontal className="size-4" aria-hidden />{open ? "Fewer" : "Filters"}</button>}
        {active && <Link href={clearHref} className={act}>Clear</Link>}
      </div>
    </form>
  );
}
