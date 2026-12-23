"use client";

import { useRef } from "react";
import { X } from "lucide-react";
import { Glass } from "@/components/brand/glass";
import { cn } from "@/components/ui/cn";
import { PageTabs } from "../ui";
import type { StudioLayoutState } from "./layout";

/**
 * A floating pane: title, page tabs, one page at a time. On phones the same pane is a bottom sheet whose top edge can
 * be dragged. It stays mounted while closed, so a study being set up survives closing the pane to pick faces.
 */
export function Pane({ side, open, layout, title, onClose, tabs, page, onPage, idBase, children, fill = false }: { side: "left" | "right"; open: boolean; layout: StudioLayoutState; title: string; onClose: () => void; tabs: { value: string; label: string; count?: number }[]; page: string; onPage: (p: string) => void; idBase: string; children: React.ReactNode; /** The page manages its own scrolling. */ fill?: boolean }) {
  const drag = useRef<{ y: number; start: number; moved: boolean } | null>(null);
  const { sheet, setSheet } = layout;
  return (
    <Glass
      role="complementary"
      aria-label={title}
      className={cn(
        "st-solid z-[35] text-studio-text flex-col min-h-0 overflow-hidden",
        open ? "flex st-in" : "hidden",
        side === "left" ? "md:left-[100px] md:w-[340px] md:top-[116px]" : "md:right-4 md:w-[300px] md:top-[80px]",
        side === "left" ? "md:max-h-[calc(100dvh-132px)]" : "md:max-h-[calc(100dvh-96px)]",
        "max-md:inset-x-3 max-md:bottom-[84px] max-md:h-[var(--sheet)]",
      )}
    >
      <button
        type="button"
        aria-label={sheet > 0.6 ? "Make the panel smaller" : "Make the panel taller"}
        className="md:hidden h-6 w-full grid place-items-center touch-none shrink-0"
        onClick={() => {
          if (!drag.current?.moved) setSheet(sheet > 0.6 ? 0.46 : 0.74);
          drag.current = null;
        }}
        onPointerDown={(e) => {
          drag.current = { y: e.clientY, start: sheet, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !(e.buttons & 1) || (!d.moved && Math.abs(e.clientY - d.y) < 4)) return;
          d.moved = true;
          setSheet(Math.min(0.76, Math.max(0.2, d.start + (d.y - e.clientY) / window.innerHeight)));
        }}
        onPointerUp={() => {
          if (!drag.current?.moved || sheet >= 0.3) return;
          setSheet(0.46);
          onClose();
        }}
      >
        <span aria-hidden className="h-1 w-10 rounded-full bg-studio-metal/60" />
      </button>
      <div className="flex items-center justify-between pl-5 pr-2.5 h-14 max-md:h-10 shrink-0">
        <h2 className="text-[20px] font-medium leading-none tracking-[-0.035em]">{title}</h2>
        <button type="button" onClick={onClose} aria-label={`Close ${title}`} className="size-9 max-md:size-11 rounded-full grid place-items-center text-studio-mute hover:text-studio-text hover:bg-studio-text/10">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {tabs.length > 1 && <PageTabs idBase={idBase} label={`${title} pages`} value={page} tabs={tabs} onChange={onPage} />}
      <div
        id={`${idBase}-page`}
        key={page}
        role={tabs.length > 1 ? "tabpanel" : undefined}
        aria-labelledby={tabs.length > 1 ? `${idBase}-tab-${page}` : undefined}
        className={cn("flex-auto min-h-0", fill ? "flex flex-col" : "overflow-y-auto overscroll-contain")}
      >
        {children}
      </div>
    </Glass>
  );
}
