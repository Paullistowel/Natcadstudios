import { Still } from "@/components/brand/film-loop";
import type { StillId } from "@/content/film";
import { cn } from "@/components/ui/cn";

/** Earlier render names still used by callers outside the workspace, mapped to film stills. */
const LEGACY = {
  "gearbox-cutaway": "gearset-top",
  "turbofan-cutaway": "fan-pod-close",
  "robot-arm-dark": "exploded-close",
  "differential-exploded": "exploded-wide",
  "transmission-cutaway": "gearset-low",
  "gearbox-blueprint": "outline-close",
} as const satisfies Record<string, StillId>;
export type EmptyMedia = keyof typeof LEGACY | StillId;

/** Empty state for a primary list: one still, what the list holds, and the next step. One per page. */
export function EmptyState({ title, children, image, action, className }: { title: string; children?: React.ReactNode; image?: EmptyMedia; action?: React.ReactNode; className?: string }) {
  const id = image ? (image in LEGACY ? LEGACY[image as keyof typeof LEGACY] : (image as StillId)) : null;
  return (
    <div className={cn("grid items-end gap-6 border-t border-studio-text pt-4 lg:grid-cols-12 lg:gap-8", className)}>
      <div className="min-w-0 max-w-lg lg:col-span-5">
        <p className="text-[22px] font-medium leading-tight tracking-[-0.03em] text-studio-text">{title}</p>
        {children && <div className="mt-3 text-[13.5px] leading-relaxed text-studio-mute">{children}</div>}
        {action && <div className="mt-6 flex flex-wrap gap-2">{action}</div>}
      </div>
      {id && (
        <div className="relative aspect-[16/8] overflow-hidden rounded-[var(--r-frame)] bg-graphite lg:order-first lg:col-span-7">
          <Still id={id} sizes="(min-width: 1024px) 50vw, 95vw" />
        </div>
      )}
    </div>
  );
}
