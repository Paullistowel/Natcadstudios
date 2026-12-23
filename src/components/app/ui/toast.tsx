"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/components/ui/cn";

export type ToastTone = "ok" | "bad" | "info";
export type ToastInput = { tone?: ToastTone; title: string; detail?: string; duration?: number };
type ToastItem = Required<Pick<ToastInput, "tone" | "title">> & { id: number; detail?: string; duration: number; leaving: boolean };
type ToastApi = { push: (t: ToastInput) => void; dismiss: (id: number) => void };

const Ctx = createContext<ToastApi | null>(null);
const NOOP: ToastApi = { push: () => undefined, dismiss: () => undefined };

/** Toast feedback for mutations. A no-op outside a provider, so shared components can always call it. */
export function useToast(): ToastApi {
  return useContext(Ctx) ?? NOOP;
}

const ICON = { ok: CheckCircle2, bad: AlertCircle, info: Info } as const;
const TONE = {
  ok: "text-ok",
  bad: "text-bad",
  info: "text-studio-cyan",
} as const;
const BAR = { ok: "bg-ok", bad: "bg-bad", info: "bg-studio-cyan" } as const;

let seq = 0;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const remove = useCallback((id: number) => {
    setItems((s) => s.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        setItems((s) => s.filter((x) => x.id !== id));
      }, 200),
    );
  }, []);

  const push = useCallback((t: ToastInput) => {
    const id = ++seq;
    const tone = t.tone ?? "info";
    const duration = t.duration ?? (tone === "bad" ? 7000 : 4200);
    // At most four visible; the oldest leave first.
    setItems((s) => [...s.filter((x) => !x.leaving).slice(-3), { id, tone, title: t.title, detail: t.detail, duration, leaving: false }]);
  }, []);

  useEffect(() => {
    const map = timers.current;
    return () => map.forEach((t) => clearTimeout(t));
  }, []);

  const api = useMemo(() => ({ push, dismiss: remove }), [push, remove]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div aria-live="polite" aria-relevant="additions" data-layer style={{ background: "transparent" }} className="ws theme-studio theme-dark fixed z-[90] bottom-4 right-4 left-4 sm:left-auto flex flex-col items-end gap-2 pointer-events-none">
        {items.map((t) => (
          <ToastView key={t.id} item={t} onDone={remove} />
        ))}
      </div>
    </Ctx.Provider>
  );
}

function ToastView({ item, onDone }: { item: ToastItem; onDone: (id: number) => void }) {
  const Icon = ICON[item.tone];
  // Dismissal is timed in JS (so it also works under reduced motion, where CSS animations are ~0 ms);
  // hovering or focusing the toast pauses the timer, and the hairline countdown pauses with it.
  const remaining = useRef(item.duration);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const resume = useCallback(() => {
    if (timer.current) return;
    started.current = Date.now();
    timer.current = setTimeout(() => onDoneRef.current(item.id), remaining.current);
  }, [item.id]);
  const pause = useCallback(() => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    remaining.current = Math.max(800, remaining.current - (Date.now() - started.current));
  }, []);
  useEffect(() => {
    resume();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [resume]);
  return (
    <div
      role={item.tone === "bad" ? "alert" : "status"}
      data-leaving={item.leaving}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
      className="ws-toast pointer-events-auto relative w-full sm:w-[22rem] overflow-hidden glass ws-glass [--r-glass:18px]"
    >
      <div className="flex items-start gap-2.5 py-3 pl-4 pr-2">
        <Icon className={cn("size-4 mt-0.5 shrink-0", TONE[item.tone])} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-medium text-studio-text leading-snug">{item.title}</p>
          {item.detail && <p className="mt-0.5 text-[12.5px] text-studio-mute leading-snug whitespace-pre-wrap break-words line-clamp-4">{item.detail}</p>}
        </div>
        <button type="button" onClick={() => onDone(item.id)} aria-label="Dismiss notification" className="-my-1 grid size-8 shrink-0 place-items-center rounded-full max-md:-my-2 max-md:size-11 text-studio-mute hover:text-studio-text hover:bg-studio-raised transition-colors">
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
      <span
        aria-hidden
        className={cn("ws-toast-timer absolute left-0 bottom-0 h-px w-full opacity-70 motion-reduce:hidden", BAR[item.tone])}
        style={{ animationDuration: `${item.duration}ms` }}
      />
    </div>
  );
}
