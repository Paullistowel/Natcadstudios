"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { useToast, type ToastInput } from "./ui/toast";
import { useConfirm, useSheet } from "./ui/dialog";
import { act } from "./ui";

type Result = { ok?: boolean; error?: string; details?: { path: string; message: string }[]; notice?: string; redirect?: string; [k: string]: unknown };

function formToObject(fd: FormData) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string") continue;
    if (k in out) out[k] = ([] as unknown[]).concat(out[k], v);
    else out[k] = v;
  }
  return out;
}

async function call(action: string, method: string, body: FormData | Record<string, unknown> | undefined): Promise<Result> {
  const init: RequestInit = { method, credentials: "same-origin" };
  if (body instanceof FormData) init.body = body;
  else if (body) {
    init.body = JSON.stringify(body);
    init.headers = { "Content-Type": "application/json" };
  }
  const res = await fetch(action, init).catch(() => null);
  if (!res) return { ok: false, error: "Network error. Please try again." };
  const data = (await res.json().catch(() => ({}))) as Result;
  if (!res.ok) return { ok: false, error: data.error ?? `Request failed (${res.status})`, details: data.details };
  return { ok: true, ...data };
}

/** "lineItems.0.unitPriceMinor" → "Unit price minor". */
export function fieldName(path: string) {
  const last = path.split(".").filter((p) => p && !/^\d+$/.test(p)).pop() ?? "";
  const s = last.replace(/([A-Z])/g, " $1").toLowerCase().trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Marks the rejected controls and moves focus to the first one. */
function markInvalid(form: HTMLFormElement, details: Result["details"]) {
  form.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute("aria-invalid"));
  const bad = (details ?? []).flatMap((d) => [...form.querySelectorAll<HTMLElement>(`[name="${CSS.escape(d.path)}"]:not([type="hidden"])`)]);
  bad.forEach((el) => el.setAttribute("aria-invalid", "true"));
  bad[0]?.focus();
}

/** Notices up to this length are shown whole in the toast; longer ones (activation links) stay inline, selectable. */
const SHORT = 90;

/** Toast for a finished mutation. The inline result message stays as the persistent record. */
function toastFor(r: Result, label: string | null | undefined, successMessage?: string): ToastInput {
  if (!r.ok) {
    const detail = r.details?.length ? r.details.map((d) => `${d.path ? `${fieldName(d.path)}: ` : ""}${d.message}`).join("\n") : undefined;
    return { tone: "bad", title: r.error ?? "The request failed", detail };
  }
  const text = r.notice ?? successMessage;
  const title = label ? `${label}: completed` : "Completed";
  // Long notices (e.g. activation links) stay inline where they can be selected; the toast just confirms.
  return { tone: "ok", title: text && text.length <= SHORT ? text : title, detail: text && text.length > SHORT ? "Details are shown below the form." : undefined };
}

/**
 * Generic form → API route. Sends JSON (or multipart when a file is attached), shows pending / error /
 * success states and refreshes server components on success. Authorisation is enforced by the API.
 */
export function ApiForm({
  action,
  method = "POST",
  children,
  submitLabel = "Save",
  pendingLabel,
  confirm,
  className,
  resetOnSuccess = false,
  successMessage,
  submitVariant = "studio",
  extra,
  footer,
}: {
  action: string;
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  children?: React.ReactNode;
  submitLabel?: string | null;
  pendingLabel?: string;
  confirm?: string;
  className?: string;
  resetOnSuccess?: boolean;
  successMessage?: string;
  submitVariant?: ButtonProps["variant"];
  /** Extra JSON fields merged into the body. */
  extra?: Record<string, unknown>;
  footer?: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const sheet = useSheet();
  const ref = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (confirm && !(await ask({ message: confirm, confirmLabel: submitLabel ?? undefined }))) return;
    setPending(true);
    setResult(null);
    const fd = new FormData(form);
    const hasFile = [...fd.values()].some((v) => typeof v !== "string" && v.size > 0);
    let body: FormData | Record<string, unknown>;
    if (hasFile) {
      for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, String(v));
      body = fd;
    } else body = { ...formToObject(fd), ...(extra ?? {}) };
    const r = await call(action, method, body);
    setPending(false);
    setResult(r);
    markInvalid(form, r.ok ? [] : r.details);
    toast.push(toastFor(r, submitLabel, successMessage));
    if (r.ok) {
      if (resetOnSuccess) ref.current?.reset();
      if (sheet && (r.notice ?? successMessage ?? "").length <= SHORT) sheet.close();
      if (r.redirect) router.push(r.redirect);
      else router.refresh();
    }
  }

  return (
    <form ref={ref} onSubmit={onSubmit} aria-busy={pending || undefined} className={cn("flex flex-col gap-5", className)} noValidate>
      {children}
      {(submitLabel !== null || footer) && (
        <div className="flex flex-wrap items-center gap-3">
          {submitLabel !== null && (
            <Button type="submit" size="sm" variant={submitVariant} disabled={pending}>
              {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
              {pending ? (pendingLabel ?? "Saving…") : submitLabel}
            </Button>
          )}
          {footer}
        </div>
      )}
      <ResultView result={result} successMessage={successMessage} />
    </form>
  );
}

function ResultView({ result, successMessage }: { result: Result | null; successMessage?: string }) {
  if (!result) return null;
  if (!result.ok)
    return (
      <div role="alert" className="ws-fade-in text-[13px] text-bad">
        {result.error}
        {result.details && result.details.length > 0 && (
          <ul className="mt-1 list-disc pl-4">
            {result.details.map((d, i) => (
              <li key={i}>
                {d.path ? `${fieldName(d.path)}: ` : null}{d.message}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  const text = result.notice ?? successMessage;
  if (!text) return null;
  return (
    <p role="status" className="ws-fade-in select-all whitespace-pre-wrap break-words text-[13px] text-ok">
      {text}
    </p>
  );
}

/** One-click API action (e.g. release, approve, delete). */
export function ApiButton({
  action,
  method = "POST",
  body,
  children,
  confirm,
  variant = "studio-ghost",
  className,
  successMessage,
  ariaLabel,
}: {
  action: string;
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  body?: Record<string, unknown>;
  children: React.ReactNode;
  confirm?: string;
  /** `text` renders the in-row text action. */
  variant?: ButtonProps["variant"] | "text";
  className?: string;
  successMessage?: string;
  /** Accessible name when the visible text is not unique on the page. */
  ariaLabel?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const label = typeof children === "string" ? children : null;
  async function run() {
    if (confirm && !(await ask({ message: confirm, confirmLabel: label ?? undefined }))) return;
    setPending(true);
    setResult(null);
    const r = await call(action, method, body ?? {});
    setPending(false);
    setResult(r);
    toast.push(toastFor(r, label, successMessage));
    if (r.ok) {
      if (r.redirect) router.push(r.redirect);
      else router.refresh();
    }
  }
  const inner = (
    <>
      {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
      {children}
    </>
  );
  // The toast already confirms short results; only errors and long notices need a place on the page.
  const inline = result && (!result.ok || (result.notice ?? successMessage ?? "").length > SHORT) ? result : null;
  return (
    <span className={cn("inline-flex min-w-0 flex-col items-start gap-1", className)}>
      {variant === "text" ? (
        <button type="button" disabled={pending} aria-label={ariaLabel} onClick={() => void run()} className={cn(act, "disabled:opacity-50")}>{inner}</button>
      ) : (
        <Button type="button" size="sm" variant={variant} disabled={pending} aria-label={ariaLabel} onClick={() => void run()}>{inner}</Button>
      )}
      <ResultView result={inline} successMessage={successMessage} />
    </span>
  );
}
