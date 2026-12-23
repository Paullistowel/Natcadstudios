import Link from "next/link";
import { Info, ShieldAlert } from "lucide-react";
import { cn } from "@/components/ui/cn";

/*
 * Workspace kit. One of each: page header, plate, section, table, definition list, notice.
 * Working screens: header on the field, then the work on a white plate. Dashboard and projects: the header sits
 * over a backdrop (see hero.tsx). Steel blue = active, selected, link, progress. Pills are things you can press.
 */

export type Crumb = { label: string; href?: string };

/** Horizontal padding shared by headers and plates, so every left edge on the page lines up. */
export const gutter = "px-4 sm:px-6 lg:px-8";

/** In-row text action. The only link style inside tables and lists apart from the record name itself. */
export const act =
  "inline-flex items-center gap-1.5 text-left text-[13px] font-medium text-studio-cyan decoration-1 underline-offset-[5px] hover:underline max-md:min-h-11";

/** Link on a record's own name or code. */
export const recordLink = "font-medium text-studio-cyan decoration-1 underline-offset-[5px] hover:underline";

export function PageHeader({
  crumbs = [],
  title,
  count,
  description,
  actions,
  className,
  children,
}: {
  crumbs?: Crumb[];
  title: React.ReactNode;
  /** Real number of records, set at title size beside the title. */
  count?: number;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  /** Extra content under the title row (tabs, key figures). */
  children?: React.ReactNode;
}) {
  return (
    <header className={cn(gutter, "pt-4 pb-6 lg:pt-6", className)}>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Breadcrumbs items={crumbs} />
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="mt-6 grid items-end gap-x-8 gap-y-4 lg:mt-9 lg:grid-cols-12">
        <h1 className="font-display text-balance text-[clamp(2rem,4vw,3.5rem)] font-medium leading-[0.98] tracking-[-0.045em] text-studio-text lg:col-span-8">
          {title}
          {count !== undefined && <span className="ml-[0.3em] tabular-nums text-studio-mute">{count.toLocaleString("en-GB")}</span>}
        </h1>
        {description && <div className="max-w-md text-[13.5px] leading-relaxed text-studio-mute lg:col-span-4 lg:justify-self-end">{description}</div>}
      </div>
      {children}
    </header>
  );
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (items.length === 0) return <span />;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex flex-wrap items-center text-[13px] text-studio-mute">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i} className="flex min-w-0 items-center">
              {i > 0 && <span aria-hidden className="mx-2 text-studio-metal">/</span>}
              {c.href && !last ? (
                <Link href={c.href} className="truncate decoration-1 underline-offset-4 hover:text-studio-text hover:underline">{c.label}</Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={cn("truncate", last && "text-studio-text")}>{c.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** White plate that carries the page's work. */
export function Plate({ children, className, as: As = "div", ...rest }: { children: React.ReactNode; className?: string; as?: "div" | "section" | "aside" | "article" } & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={cn("min-w-0 rounded-[var(--r-frame)] bg-studio-panel py-6 lg:py-8", gutter, className)} {...rest}>
      {children}
    </As>
  );
}

/** Default page body: one plate holding ruled sections. */
export function Body({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="relative px-2 pb-2 lg:px-0 lg:pb-3">
      <Plate className={cn("space-y-12", className)}>{children}</Plate>
    </div>
  );
}

/** Work beside a narrower column of decisions or facts. The column comes first on small screens when `asideFirst`. */
export function Split({ children, aside, asideFirst = false, className }: { children: React.ReactNode; aside: React.ReactNode; asideFirst?: boolean; className?: string }) {
  return (
    <div className={cn("relative grid items-start gap-2 px-2 pb-2 lg:gap-3 lg:px-0 lg:pb-3 xl:grid-cols-[minmax(0,1fr)_24rem]", className)}>
      <div className="min-w-0 space-y-2 lg:space-y-3">{children}</div>
      <aside className={cn("min-w-0 space-y-2 lg:space-y-3", asideFirst && "max-xl:order-first")}>{aside}</aside>
    </div>
  );
}

export function Section({ title, aside, children, className, id }: { title: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section className={cn("min-w-0 scroll-mt-6", className)} id={id} aria-labelledby={id ? `${id}-h` : undefined}>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-studio-text pt-3 pb-4">
        <h2 id={id ? `${id}-h` : undefined} className="text-[17px] font-medium leading-tight tracking-[-0.02em] text-studio-text">{title}</h2>
        {aside && <div className="text-[13px] text-studio-mute">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** Minor heading inside a section. */
export function SubHead({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h3 className={cn("mb-3 text-[13.5px] font-medium text-studio-text", className)}>{children}</h3>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="border-t border-studio-line py-4 text-[13.5px] leading-relaxed text-studio-mute">{children}</p>;
}

/** "UNDER_REVIEW" → "Under review". Codes that are not plain enum words are left alone. */
export function human(v: string) {
  if (!/^[A-Z][A-Z_ ]+$/.test(v)) return v;
  const s = v.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const TAG_DOTS = {
  neutral: "border border-studio-mute",
  cyan: "bg-studio-cyan",
  ok: "bg-ok",
  warn: "bg-warn",
  bad: "bg-bad",
};
const TAG_TEXT = { neutral: "text-studio-mute", cyan: "text-studio-text", ok: "text-ok", warn: "text-warn", bad: "text-bad" };
export type TagTone = keyof typeof TAG_DOTS;

/** State read-out: marker and word, never boxed. */
export function Tag({ children, tone = "neutral", className, title }: { children: React.ReactNode; tone?: TagTone; className?: string; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-medium", TAG_TEXT[tone], className)}>
      <span aria-hidden className={cn("size-[7px] shrink-0 rounded-full", TAG_DOTS[tone])} />
      {typeof children === "string" ? human(children) : children}
    </span>
  );
}

/** Ruled facts. */
export function Dl({ items, className }: { items: [string, React.ReactNode][]; className?: string }) {
  return (
    <dl className={cn("text-[13.5px]", className)}>
      {items.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[minmax(6rem,30%)_minmax(0,1fr)] gap-x-4 border-t border-studio-line py-2.5 last:border-b">
          <dt className="text-studio-mute">{k}</dt>
          <dd className="min-w-0 whitespace-pre-line break-words text-studio-text">{v === null || v === undefined || v === "" ? <span className="text-studio-mute">Not given</span> : v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Key figures in a header: label above, value below, on a shared baseline. */
export function Facts({ items, className }: { items: [string, React.ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-x-6 gap-y-4 border-t border-studio-text pt-3 text-[13.5px] md:grid-cols-4", className)}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[12.5px] text-studio-mute">{k}</dt>
          <dd className="mt-1 min-w-0 break-words text-studio-text">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Table classes. Add `stack` to tables whose rows are records; use `pin` on wide comparison tables. */
export const tbl = {
  wrap: "relative overflow-x-auto overscroll-x-contain max-md:-mx-4 max-md:px-4",
  table: "ws-table w-full border-separate border-spacing-0 text-[13.5px]",
  stack: "ws-table ws-stack w-full border-separate border-spacing-0 text-[13.5px]",
  pin: "ws-pin",
  th: "border-b border-studio-text py-2 pr-5 text-left align-bottom text-[12.5px] font-normal text-studio-mute whitespace-nowrap last:pr-0",
  td: "border-b border-studio-line py-3 pr-5 align-top text-studio-text last:pr-0",
  tr: "",
  num: "text-right font-mono text-[12.5px] tabular-nums whitespace-nowrap",
};

export function FilterField({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-[12.5px] text-studio-mute", className)}>
      {label}
      {children}
    </label>
  );
}

export function Notice({ children, tone = "info", className }: { children: React.ReactNode; tone?: "info" | "warn"; className?: string }) {
  const Icon = tone === "warn" ? ShieldAlert : Info;
  return (
    <div role="note" className={cn("flex gap-3 text-[13px] leading-relaxed", tone === "warn" ? "text-studio-text" : "text-studio-mute", className)}>
      <Icon className={cn("mt-[3px] size-4 shrink-0", tone === "warn" ? "text-warn" : "text-studio-mute")} aria-hidden />
      <div className="max-w-3xl">{children}</div>
    </div>
  );
}

export function SafetyNotice({ className }: { className?: string }) {
  return (
    <Notice tone="warn" className={className}>
      Simulation-derived checks do not, on their own, establish safety, fitness for purpose or certification. Regulated or safety-critical
      applications require professional engineering review against the applicable standards, supported by physical testing where appropriate.
    </Notice>
  );
}

export function Progress({ percent, label, className }: { percent: number; label?: string; className?: string }) {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className={cn("flex min-w-[120px] items-center gap-3", className)}>
      <div className="h-1 flex-1 bg-studio-line" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? "Progress"}>
        <div className="h-full bg-studio-cyan transition-[width] duration-300" style={{ width: `${p}%` }} />
      </div>
      <span className="w-9 text-right font-mono text-[12px] tabular-nums text-studio-text">{p}%</span>
    </div>
  );
}

const SEGMENT: Record<string, string> = {
  COMPLETE: "bg-studio-cyan",
  IN_PROGRESS: "bg-[linear-gradient(90deg,var(--s-cyan)_50%,var(--s-line)_50%)]",
  BLOCKED: "bg-bad",
};

/** One segment per milestone in plan order: solid = complete, half = in progress, red = blocked. */
export function MilestoneTrack({ statuses, className, showCount = true }: { statuses: string[]; className?: string; showCount?: boolean }) {
  const done = statuses.filter((s) => s === "COMPLETE").length;
  const blocked = statuses.filter((s) => s === "BLOCKED").length;
  if (statuses.length === 0) return <span className="text-[12.5px] text-studio-mute">No milestones</span>;
  return (
    <div className={cn("flex min-w-[130px] items-center gap-3", className)}>
      <div className="flex h-2 flex-1 gap-[3px]" role="img" aria-label={`${done} of ${statuses.length} milestones complete${blocked ? `, ${blocked} blocked` : ""}`}>
        {statuses.map((s, i) => <span key={i} className={cn("flex-1", SEGMENT[s] ?? "bg-studio-line")} />)}
      </div>
      {showCount && <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-studio-text">{done}/{statuses.length}</span>}
    </div>
  );
}

/** Release stages in order, with the current one named. */
export function StageTrack({ stages, current }: { stages: readonly string[]; current: string }) {
  const at = stages.indexOf(current);
  return (
    <span className="inline-flex flex-col gap-1.5">
      <span className="text-[12.5px] font-medium text-studio-text">{human(current)}</span>
      <span className="flex w-24 gap-[3px]" aria-hidden>
        {stages.map((s, i) => <span key={s} className={cn("h-1 flex-1", i <= at ? "bg-studio-cyan" : "bg-studio-line")} />)}
      </span>
      <span className="sr-only">Stage {at + 1} of {stages.length}</span>
    </span>
  );
}

export function fmtDate(d: Date | string | null | undefined, withTime = false) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleString("en-GB", withTime ? { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" } : { dateStyle: "medium", timeZone: "UTC" }) + (withTime ? " UTC" : "");
}

export function toDateInput(d: Date | null | undefined) {
  return d ? d.toISOString().slice(0, 10) : "";
}

export function toDateTimeInput(d: Date | null | undefined) {
  return d ? d.toISOString().slice(0, 16) : "";
}

export function fmtSize(n: number) {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

export const ENQUIRY_TONE: Record<string, TagTone> = {
  NEW: "cyan",
  UNDER_REVIEW: "neutral",
  INFO_REQUESTED: "warn",
  CONSULTATION: "neutral",
  QUOTATION_SENT: "neutral",
  AWAITING_APPROVAL: "warn",
  APPROVED: "ok",
  DECLINED: "bad",
  CONVERTED: "ok",
};

export const PROJECT_TONE: Record<string, TagTone> = {
  PLANNING: "neutral",
  ACTIVE: "cyan",
  ON_HOLD: "warn",
  IN_REVIEW: "warn",
  DELIVERED: "ok",
  CLOSED: "neutral",
};

export const QUOTE_TONE: Record<string, TagTone> = { DRAFT: "neutral", SENT: "cyan", ACCEPTED: "ok", REJECTED: "bad" };
export const MILESTONE_TONE: Record<string, TagTone> = { PENDING: "neutral", IN_PROGRESS: "cyan", COMPLETE: "ok", BLOCKED: "bad" };
