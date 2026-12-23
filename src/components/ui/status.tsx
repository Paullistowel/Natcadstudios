import { CheckCircle2, XCircle, AlertTriangle, CircleDashed, Loader2, Clock } from "lucide-react";
import { cn } from "./cn";

const CHECK: Record<string, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  PASSED: { label: "Passed", cls: "text-ok", Icon: CheckCircle2 },
  FAILED: { label: "Failed", cls: "text-bad", Icon: XCircle },
  WARNING: { label: "Warning", cls: "text-warn", Icon: AlertTriangle },
  NOT_EVALUATED: { label: "Not evaluated", cls: "text-na", Icon: CircleDashed },
  QUEUED: { label: "Queued", cls: "text-na", Icon: Clock },
  RUNNING: { label: "Running", cls: "text-studio-cyan [.theme-night_&]:text-white", Icon: Loader2 },
  SUCCEEDED: { label: "Succeeded", cls: "text-ok", Icon: CheckCircle2 },
  CANCELLED: { label: "Cancelled", cls: "text-na", Icon: XCircle },
  UPLOADED: { label: "Awaiting processing", cls: "text-na", Icon: Clock },
  PROCESSING: { label: "Processing", cls: "text-studio-cyan [.theme-night_&]:text-white", Icon: Loader2 },
  READY: { label: "Ready", cls: "text-ok", Icon: CheckCircle2 },
};

/** Engineering status indicator: icon + text (never colour alone). */
export function StatusBadge({ status, className, label }: { status: string; className?: string; label?: string }) {
  const s = CHECK[status] ?? { label: status.replace(/_/g, " ").toLowerCase(), cls: "text-na", Icon: CircleDashed };
  const spin = status === "RUNNING" || status === "PROCESSING";
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[12.5px] font-medium tracking-[-0.005em]", s.cls, className)}>
      <s.Icon className={cn("size-3.5 shrink-0", spin && "animate-spin")} strokeWidth={2.2} aria-hidden />
      <span>{label ?? s.label}</span>
    </span>
  );
}

/** Outline pill for workflow states (enquiry, project, quotation). `accent` is the inverted plate. */
export function StatePill({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "accent" | "ok" | "warn" | "bad"; className?: string }) {
  const tones = {
    neutral: "border-current text-ink-2 [.theme-studio_&]:text-studio-text [.theme-night_&]:text-night-text",
    accent: "border-studio-cyan bg-studio-cyan text-studio-bg [.theme-night_&]:border-white [.theme-night_&]:bg-white [.theme-night_&]:text-night",
    ok: "border-current text-ok",
    warn: "border-current text-warn",
    bad: "border-current text-bad",
  };
  return <span className={cn("inline-flex h-6 items-center rounded-full border px-2.5 text-[12px] font-medium leading-none whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

/** Label for demonstration content — must be shown wherever synthetic/sample data appears. */
export function DemoLabel({ kind = "SYNTHETIC_DEMO", className }: { kind?: string; className?: string }) {
  const text = kind === "INTERNAL_DEMO" ? "Natcadstudios design" : kind === "SAMPLE" ? "Sample data, not a solver result" : "Synthetic demonstration";
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[12px] font-medium text-warn", className)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {text}
    </span>
  );
}
