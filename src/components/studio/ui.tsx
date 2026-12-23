"use client";

import { useId } from "react";
import { Info } from "lucide-react";
import { cn } from "@/components/ui/cn";

/** Shared control styles: pills and soft fields. Steel blue marks what is active; oxblood is only for `btnPrimary`. */
export const btn =
  "h-9 max-md:h-11 px-3 inline-flex items-center justify-center gap-1.5 text-[13px] font-medium rounded-full border border-studio-metal/50 text-studio-text transition-colors duration-150 hover:border-studio-cyan disabled:opacity-40 disabled:pointer-events-none";
export const btnSolid =
  "h-9 max-md:h-11 px-3.5 inline-flex items-center justify-center gap-1.5 text-[13px] font-medium rounded-full bg-studio-cyan text-studio-bg transition-opacity duration-150 hover:opacity-85 disabled:opacity-40 disabled:pointer-events-none";
/** The one primary action in a pane: submitting a study. */
export const btnPrimary = btnSolid.replace("bg-studio-cyan text-studio-bg", "bg-accent text-studio-bg");
export const link = "text-studio-cyan underline decoration-current/40 underline-offset-[3px] hover:decoration-current";
export const studioInput =
  "w-full h-9 max-md:h-11 rounded-[10px] bg-studio-text/[0.05] border border-studio-metal/40 px-2.5 text-[13px] text-studio-text placeholder:text-studio-mute hover:border-studio-metal focus:border-studio-cyan focus:outline-none aria-[invalid=true]:border-bad [&>option]:bg-studio-panel [&>option]:text-studio-text";

/** Ruled section of a pane. Panes are paged rather than collapsed, so sections are always open. */
export function PanelSection({ title, aside, children, className }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("px-5 pt-4 pb-4 [&+section]:border-t border-studio-line", className)}>
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h3 id={id} className="text-[13.5px] font-semibold tracking-[-0.01em] text-studio-text">{title}</h3>
        {aside && <div className="text-[12px] text-studio-mute font-mono shrink-0">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** Page tabs of a pane (ARIA tabs with arrow keys). */
export function PageTabs<T extends string>({ value, tabs, onChange, label, idBase }: { value: T; tabs: { value: T; label: string; count?: number; alert?: boolean }[]; onChange: (v: T) => void; label: string; idBase: string }) {
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.value === value);
    const n = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + step + tabs.length) % tabs.length;
    onChange(tabs[n].value);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[n]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="st-noscroll flex gap-4 overflow-x-auto px-5 border-b border-studio-line shrink-0">
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            id={`${idBase}-tab-${t.value}`}
            aria-controls={`${idBase}-page`}
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.value)}
            className={cn("relative h-10 max-md:h-11 shrink-0 whitespace-nowrap text-[13px] transition-colors outline-offset-[-2px]", on ? "font-medium text-studio-text" : "text-studio-mute hover:text-studio-text")}
          >
            {t.label}
            {t.count != null && t.count > 0 && <span className={cn("ml-1 font-mono text-[11.5px]", t.alert ? "text-bad" : "text-studio-mute")}>{t.count}</span>}
            {on && <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-studio-cyan" />}
          </button>
        );
      })}
    </div>
  );
}

/** One-of-many choice in a single pill. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: { value: T; label: React.ReactNode; title?: string; disabled?: boolean }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    const enabled = options.filter((o) => !o.disabled);
    const i = enabled.findIndex((o) => o.value === value);
    const next = enabled[(i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) + enabled.length) % enabled.length];
    if (!next) return;
    e.preventDefault();
    onChange(next.value);
    e.currentTarget.querySelector<HTMLElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={cn("flex p-0.5 rounded-full bg-studio-text/[0.07]", className)}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            data-value={o.value}
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            title={o.title}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex-1 h-8 max-md:h-10 rounded-full px-2.5 text-[13px] whitespace-nowrap transition-colors duration-150 disabled:opacity-35 disabled:cursor-not-allowed",
              on ? "bg-studio-cyan text-studio-bg font-medium" : "text-studio-mute hover:text-studio-text",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Tip({ label, shortcut, side = "bottom" }: { label: string; shortcut?: string; side?: "bottom" | "top" | "right" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "st-tip rounded-lg px-2.5 py-1.5 text-[12px] font-medium flex items-center gap-2",
        side === "bottom" && "top-full mt-2 left-1/2 -translate-x-1/2",
        side === "top" && "bottom-full mb-2 left-1/2 -translate-x-1/2",
        side === "right" && "left-full ml-2 top-1/2 -translate-y-1/2",
      )}
    >
      {label}
      {shortcut && <kbd className="font-mono text-[11px] opacity-70">{shortcut}</kbd>}
    </span>
  );
}

export function IconButton({ label, onClick, active, disabled, children, className, tipSide = "bottom" }: { label: string; onClick?: () => void; active?: boolean; disabled?: boolean; children: React.ReactNode; className?: string; tipSide?: "bottom" | "top" | "right" }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "st-tip-host relative inline-grid place-items-center size-9 max-md:size-11 rounded-full shrink-0 transition-colors duration-150 disabled:opacity-35 disabled:pointer-events-none",
        active ? "bg-studio-cyan text-studio-bg" : "text-studio-text hover:bg-studio-text/10",
        className,
      )}
    >
      {children}
      <Tip label={label} side={tipSide} />
    </button>
  );
}

export function Range({ label, value, min, max, step, onChange, display, disabled }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; display?: React.ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] text-studio-mute">{label}</label>
        <span className="font-mono text-[12.5px] text-studio-text">{display ?? value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="st-range mt-0.5"
        style={{ "--p": `${((value - min) / (max - min || 1)) * 100}%` } as React.CSSProperties}
      />
    </div>
  );
}

export function Toggle({ label, checked, onChange, disabled, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; hint?: string }) {
  return (
    <label className={cn("flex items-center gap-2.5 min-h-8 max-md:min-h-11 text-[13px]", disabled ? "text-studio-mute" : "text-studio-text cursor-pointer")} title={hint}>
      <input type="checkbox" className="st-check" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** Ruled property rows: name left, measured value right in mono. */
export function KV({ rows, className }: { rows: [string, React.ReactNode][]; className?: string }) {
  return (
    <dl className={cn("text-[13px] [&>div:last-child]:border-b-0", className)}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 border-b border-studio-line py-[7px]">
          <dt className="text-studio-mute shrink-0 max-w-[60%]">{k}</dt>
          <dd className="font-mono text-[12.5px] text-right text-studio-text [overflow-wrap:anywhere]">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Explain({ children, tone = "info", className }: { children: React.ReactNode; tone?: "info" | "warn" | "bad"; className?: string }) {
  return (
    <div role="note" className={cn("text-[13px] leading-relaxed", tone === "info" ? "text-studio-mute" : cn("border-l-2 pl-3 text-studio-text", tone === "warn" ? "border-warn" : "border-bad"), className)}>
      {children}
    </div>
  );
}

/** A short statement with its full text one click away. */
export function More({ summary, children, className, tone = "plain" }: { summary: React.ReactNode; children: React.ReactNode; className?: string; tone?: "plain" | "warn" }) {
  return (
    <details className={cn("st-more text-[12.5px] leading-relaxed", className)}>
      <summary className="list-none flex items-center gap-2 min-h-8 max-md:min-h-11 cursor-pointer text-studio-text">
        <Info className={cn("size-4 shrink-0", tone === "warn" ? "text-warn" : "text-studio-mute")} strokeWidth={1.7} aria-hidden />
        <span>{summary}</span>
      </summary>
      <div className="pl-6 pt-1 pb-2 text-studio-mute space-y-2">{children}</div>
    </details>
  );
}

/** Small print under a control or table. */
export const note = "text-[12px] leading-relaxed text-studio-mute";
