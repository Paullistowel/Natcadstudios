import { forwardRef, useId } from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "./cn";

/*
 * Form controls read like a printed form: a faint tint, square corners and one rule underneath. Hover darkens the
 * rule, focus doubles it in steel blue, an error turns it `bad` and the Field prints an icon and message (never colour
 * alone). `studio` is the denser workspace size. Text is 16px on small screens so iOS does not zoom on focus.
 */
const shared = [
  "w-full rounded-none border-0 transition-[box-shadow,background-color] duration-200 ease-[var(--ease-out)] focus:outline-none",
  "aria-[invalid=true]:shadow-[inset_0_-2px_0_0_var(--bad)] disabled:opacity-55",
].join(" ");
const control = cn(
  shared,
  "bg-ink/[0.045] px-3 text-[16px] text-ink placeholder:text-mist",
  "shadow-[inset_0_-1px_0_0_var(--mist)] hover:shadow-[inset_0_-1px_0_0_var(--ink)]",
  "focus:bg-ink/[0.07] focus:shadow-[inset_0_-2px_0_0_var(--cyan)]",
);
const studioControl = cn(
  shared,
  "bg-studio-text/[0.045] px-2.5 text-[16px] md:text-[13.5px] text-studio-text placeholder:text-studio-mute",
  "shadow-[inset_0_-1px_0_0_var(--s-mute)] hover:shadow-[inset_0_-1px_0_0_var(--s-text)]",
  "focus:bg-studio-text/[0.07] focus:shadow-[inset_0_-2px_0_0_var(--s-cyan)]",
);
const heights = { light: "h-12", studio: "h-9 max-md:h-11" } as const;

/** Class for a bare `<input type="file">` in the workspace: the browser button becomes an outline pill. */
export const fileInputClass =
  "block w-full text-[13px] text-studio-mute file:mr-3 file:h-9 max-md:file:h-11 file:cursor-pointer file:rounded-full file:border file:border-solid file:border-studio-metal file:bg-transparent file:px-4 file:text-[13px] file:font-medium file:text-studio-text hover:file:border-studio-text";

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
  tone = "light",
  htmlFor,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
  tone?: "light" | "studio";
  htmlFor?: string;
}) {
  return (
    <div className={cn("group/field flex flex-col gap-1.5", className)}>
      <label
        htmlFor={htmlFor}
        className={cn(
          "text-[13px] font-medium tracking-[-0.005em]",
          tone === "light" ? "text-ink" : "text-studio-text",
        )}
      >
        {label}
        {required && <span className={cn("ml-0.5", tone === "light" ? "text-mist" : "text-studio-mute")} aria-hidden>*</span>}
      </label>
      {children}
      {hint && !error && <p className={cn("text-xs leading-relaxed", tone === "light" ? "text-mist" : "text-studio-mute")}>{hint}</p>}
      {error && (
        <p className="flex items-start gap-1.5 text-xs text-bad" role="alert">
          <AlertCircle className="size-3.5 mt-px shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

type Tone = { tone?: "light" | "studio" };

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & Tone>(function Input(
  { className, tone = "light", ...p },
  ref,
) {
  return <input ref={ref} className={cn(tone === "light" ? control : studioControl, heights[tone], className)} {...p} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement> & Tone>(function Textarea(
  { className, tone = "light", rows = 4, ...p },
  ref,
) {
  return <textarea ref={ref} rows={rows} className={cn(tone === "light" ? control : studioControl, "py-2.5 leading-relaxed", className)} {...p} />;
});

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement> & Tone>(function Select(
  { className, tone = "light", children, ...p },
  ref,
) {
  return (
    <select ref={ref} className={cn(tone === "light" ? control : studioControl, heights[tone], "appearance-auto", className)} {...p}>
      {children}
    </select>
  );
});

export function useFieldId(prefix: string) {
  return `${prefix}-${useId()}`;
}
