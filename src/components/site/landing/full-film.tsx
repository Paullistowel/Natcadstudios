"use client";

import { useEffect, useRef, useState } from "react";
import { Play, X } from "lucide-react";
import { FILM, STILLS, still } from "@/content/film";
import { cn } from "@/components/ui/cn";

/** Opens the whole film with sound. The 32 MB file is requested only once the visitor presses play. */
export function FullFilm({ className, compact }: { className?: string; /** Round play button only, sized to the text beside it. */ compact?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const d = dialog.current;
    if (!open || !d) return;
    d.showModal();
    document.documentElement.classList.add("menu-open");
    return () => document.documentElement.classList.remove("menu-open");
  }, [open]);

  return (
    <>
      {compact ? (
        <button type="button" onClick={() => setOpen(true)} aria-label="Watch the film" title="Watch the film" className={cn("grid size-[0.68em] shrink-0 place-items-center rounded-full bg-[var(--cta)] text-white transition-transform duration-200 hover:scale-105", className)}><Play className="size-[0.3em] translate-x-[6%] fill-current" aria-hidden /></button>
      ) : <button type="button" onClick={() => setOpen(true)} className={cn("glass flex h-13 items-center gap-3 pl-5 pr-6 text-[15px] font-medium [--r-glass:999px]", className)}>
        <Play className="size-4 fill-current" aria-hidden />Watch the film
      </button>}
      {open && (
        <dialog
          ref={dialog}
          aria-label="The full film, with sound"
          onClose={() => setOpen(false)}
          className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-night text-white backdrop:bg-night"
        >
          <video src={FILM.fullFilm.src} poster={still(FILM.fullFilm.poster)} controls autoPlay playsInline aria-label={STILLS[FILM.fullFilm.poster]} className="size-full object-contain" />
          <button type="button" autoFocus onClick={() => dialog.current?.close()} aria-label="Close film" className="absolute right-3 top-3 grid size-12 place-items-center rounded-full bg-white text-ink focus-visible:outline-white"><X className="size-5" aria-hidden /></button>
        </dialog>
      )}
    </>
  );
}
