import { Logo } from "@/components/ui/logo";
import { Glass } from "@/components/brand/glass";
import { FilmLoop, Still } from "@/components/brand/film-loop";
import { FILM, type StillId } from "@/content/film";
import { cn } from "@/components/ui/cn";

/** A full-viewport film with one glass panel. Sign in and activation use different film and opposite sides. */
export function AuthShell({ scene, side, title, children, footnote }: { scene: keyof typeof FILM | StillId; side: "left" | "right"; title: string; children: React.ReactNode; footnote?: React.ReactNode }) {
  const clip = scene in FILM ? FILM[scene as keyof typeof FILM] : null;
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-night">
      <div className="fixed inset-0 -z-10">{clip ? <FilmLoop clip={clip} priority controls={false} /> : <Still id={scene as StillId} priority />}<div aria-hidden className="absolute inset-0 bg-night/25" /></div>
      <div className="px-5 pt-6 sm:px-8 lg:px-10 lg:pt-8"><Logo className="!text-white" /></div>
      <div className={cn("flex flex-1 items-end p-3 sm:items-center sm:justify-center sm:p-8 lg:items-end lg:p-10", side === "left" ? "lg:justify-start" : "lg:justify-end")}>
        <Glass className="w-full max-w-[460px] p-6 [--glass-fill:rgb(244_247_250/0.84)] sm:p-9">
          <h1 className="mb-8 text-[clamp(2.8rem,4.8vw,4.8rem)] font-medium leading-[0.88] tracking-[-0.06em] text-ink">{title}</h1>
          {children}
          {footnote && <p className="mt-6 text-[14px] leading-[1.5] text-ink-2">{footnote}</p>}
        </Glass>
      </div>
    </main>
  );
}
