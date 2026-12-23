"use client";

import { ClipboardCheck, Eye, FlaskConical, Gauge, PencilRuler, Waypoints, type LucideIcon } from "lucide-react";
import { Glass } from "@/components/brand/glass";
import { cn } from "@/components/ui/cn";
import { MODES, type Mode } from "../data";

export const MODE_LABEL: Record<Mode, string> = { VIEW: "View", DESIGN: "Design", SIMULATE: "Simulate", TEST: "Test", VALIDATE: "Validate", RESULTS: "Results" };
const ICON: Record<Mode, LucideIcon> = { VIEW: Eye, DESIGN: PencilRuler, SIMULATE: Waypoints, TEST: FlaskConical, VALIDATE: ClipboardCheck, RESULTS: Gauge };

/** The stages of a job, down the left edge (along the bottom on phones). Choosing the current one toggles its pane. */
export function WorkflowDock({ mode, paneOpen, onMode, reason }: { mode: Mode; paneOpen: boolean; onMode: (m: Mode) => void; reason: (m: Mode) => string | undefined }) {
  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const step = ["ArrowDown", "ArrowRight"].includes(e.key) ? 1 : ["ArrowUp", "ArrowLeft"].includes(e.key) ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button")];
    all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus();
  };
  return (
    <Glass className="z-40 md:left-4 md:top-1/2 md:-translate-y-1/2 md:w-[72px] max-md:inset-x-3 max-md:bottom-3 max-md:h-16 p-1.5">
      <nav aria-label="Workflow" onKeyDown={onKeyDown} className="flex h-full md:flex-col gap-0.5">
        {MODES.map((m) => {
          const why = reason(m);
          const on = m === mode;
          const Icon = ICON[m];
          return (
            <button
              key={m}
              type="button"
              data-mode={m}
              aria-current={on ? "step" : undefined}
              aria-expanded={on ? paneOpen : undefined}
              title={why}
              onClick={() => onMode(m)}
              className={cn(
                "flex flex-col items-center justify-center gap-1.5 rounded-[18px] max-md:flex-1 max-md:min-w-0 md:h-[58px] text-[11px] leading-none font-medium transition-colors duration-150",
                on ? "bg-studio-cyan text-studio-bg" : why ? "text-studio-mute hover:text-studio-text" : "text-studio-text hover:bg-studio-text/10",
              )}
            >
              <Icon className={cn("size-[19px]", why && !on && "opacity-55")} strokeWidth={1.6} aria-hidden />
              {MODE_LABEL[m]}
              {why && <span className="sr-only">. Not available. {why}</span>}
            </button>
          );
        })}
      </nav>
    </Glass>
  );
}
