"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Loader2, Square } from "lucide-react";
import { StatusBadge } from "@/components/ui/status";

const ACTIVE = ["QUEUED", "RUNNING"];
const POLL_MS = 3000;

/** Only the fields this widget renders; everything comes from GET /api/jobs/[id] as reported by the worker. */
const liveSchema = z.object({
  job: z.object({
    status: z.string(),
    stage: z.string().nullable(),
    progress: z.number(),
    cancelRequested: z.boolean(),
    error: z.string().nullable(),
  }),
});
type Live = z.infer<typeof liveSchema>["job"];

/**
 * Live status of a QUEUED / RUNNING job. Polls every 3 s while the tab is visible and refreshes the
 * server-rendered page once the worker reports a terminal state. Stage and progress are shown exactly
 * as the worker writes them — nothing is estimated client-side.
 */
export function JobLive({ jobId, initial, canCancel }: { jobId: string; initial: Live; canCancel: boolean }) {
  const router = useRouter();
  const [job, setJob] = useState<Live>(initial);
  const [stale, setStale] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const refreshed = useRef(false);

  const poll = useCallback(async () => {
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const parsed = liveSchema.safeParse(await res.json());
      if (!parsed.success) throw new Error("Unexpected response");
      setJob(parsed.data.job);
      setStale(false);
    } catch {
      setStale(true);
    }
  }, [jobId]);

  const active = ACTIVE.includes(job.status);

  useEffect(() => {
    if (!active) {
      if (!ACTIVE.includes(initial.status) || refreshed.current) return;
      refreshed.current = true;
      router.refresh();
      return;
    }
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void poll();
    }, POLL_MS);
    return () => window.clearInterval(t);
  }, [active, poll, router, initial.status]);

  async function cancel() {
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/cancel`, { method: "POST" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Request failed (${res.status})`);
      }
      await poll();
    } catch (e) {
      setCancelError(e instanceof Error ? e.message : "Could not cancel the job");
    } finally {
      setCancelling(false);
    }
  }

  const pct = Math.round(Math.min(1, Math.max(0, job.progress)) * 100);
  return (
    <div className="space-y-1.5" aria-live="polite">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <StatusBadge status={job.status} />
        {job.status === "RUNNING" && (
          <span className="font-mono text-[12.5px] text-studio-mute">
            {job.stage ?? "stage not reported"} · {pct}% <span className="sr-only">reported by the worker</span>
          </span>
        )}
        {job.status === "QUEUED" && <span className="text-[12px] text-studio-mute">Waiting for a worker</span>}
        {job.cancelRequested && active && <span className="text-[12.5px] font-medium text-warn">Cancel requested</span>}
      </div>
      {job.status === "RUNNING" && (
        <div className="h-1 w-full max-w-md bg-studio-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress reported by the worker">
          <div className="h-full bg-studio-cyan" style={{ width: `${pct}%` }} />
        </div>
      )}
      {job.status === "FAILED" && job.error && <p className="text-[12px] text-bad max-w-md break-words">{job.error}</p>}
      {stale && active && <p className="text-[12.5px] text-warn">Live status unavailable. Retrying.</p>}
      {canCancel && active && !job.cancelRequested && (
        <button
          type="button"
          onClick={cancel}
          disabled={cancelling}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-studio-metal px-3 text-[12.5px] font-medium text-studio-text hover:border-bad hover:text-bad disabled:opacity-50 max-md:h-11"
        >
          {cancelling ? <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden /> : <Square className="size-3" aria-hidden />}
          Cancel
        </button>
      )}
      {cancelError && (
        <p role="alert" className="text-[12.5px] text-bad">
          {cancelError}
        </p>
      )}
    </div>
  );
}
