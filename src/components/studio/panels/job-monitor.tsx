"use client";

import { useEffect, useRef, useState } from "react";
import type { JobDTO } from "@/lib/models/dto";
import { fmtDate } from "@/lib/models/types";
import { StatusBadge } from "@/components/ui/status";
import { btn } from "../ui";
import { useToast } from "@/components/app/ui/toast";

const ACTIVE = ["QUEUED", "RUNNING"];

/**
 * Live job monitor. Shows exactly what the worker reports (status, stage, progress, log) — no
 * client-side progress estimation. Polls only while the job is QUEUED or RUNNING and the tab is visible.
 */
export function JobMonitor({ initial, canCancel, showLog, onTerminal }: { initial: JobDTO; canCancel: boolean; showLog: boolean; onTerminal?: (j: JobDTO) => void }) {
  const toast = useToast();
  const [job, setJob] = useState<JobDTO>(initial);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const logRef = useRef<HTMLPreElement>(null);
  const onTerminalRef = useRef(onTerminal);
  onTerminalRef.current = onTerminal;

  useEffect(() => setJob(initial), [initial]);

  const active = ACTIVE.includes(job.status);
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(`/api/jobs/${job.id}`, { cache: "no-store" });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const next = (await res.json()).job as JobDTO;
          if (stopped) return;
          setJob(next);
          setError(null);
          if (!ACTIVE.includes(next.status)) {
            onTerminalRef.current?.(next);
            return;
          }
        } catch {
          if (!stopped) setError("Lost contact with the server; retrying…");
        }
      }
      if (!stopped) timer = setTimeout(tick, 2000);
    };
    timer = setTimeout(tick, 1500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, job.id]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [job.logTail]);

  async function cancel() {
    setCancelling(true);
    const res = await fetch(`/api/jobs/${job.id}/cancel`, { method: "POST" }).catch(() => null);
    setCancelling(false);
    if (!res?.ok) {
      const msg = (await res?.json().catch(() => null))?.error ?? "Cancel failed.";
      toast.push({ tone: "bad", title: msg });
      return setError(msg);
    }
    const next = (await res.json()).job as JobDTO;
    toast.push({ tone: "info", title: next.status === "CANCELLED" ? "Job cancelled" : "Cancellation requested", detail: next.status === "CANCELLED" ? undefined : "The worker stops between stages." });
    setJob(next);
    if (!ACTIVE.includes(next.status)) onTerminalRef.current?.(next);
  }

  const reported = job.status === "RUNNING" && (job.stage || job.progress > 0);
  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <StatusBadge status={job.status} className="[&]:text-[12.5px]" />
        <span className="font-mono text-[12px] text-studio-mute">job {job.id.slice(0, 10)}</span>
      </div>
      {job.status === "QUEUED" && <p className="text-[12.5px] text-studio-mute">Waiting for an engine worker to claim the job{job.cancelRequested ? " (cancel requested)" : ""}.</p>}
      {reported && (
        <div>
          <div className="flex items-baseline justify-between text-[12px]">
            <span className="text-studio-text">{job.stage ?? "Running"}</span>
            <span className="font-mono text-studio-mute">{Math.round(job.progress * 100)} % reported by worker</span>
          </div>
          <div className="mt-1 h-[3px] bg-studio-line overflow-hidden" role="progressbar" aria-valuenow={Math.round(job.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Worker-reported progress">
            <div className="h-full bg-studio-text transition-[width]" style={{ width: `${Math.max(0, Math.min(1, job.progress)) * 100}%` }} />
          </div>
        </div>
      )}
      {job.status === "RUNNING" && !reported && <p className="text-[12.5px] text-studio-mute">Running — the worker has not reported a stage yet.</p>}
      {job.cancelRequested && job.status === "RUNNING" && <p className="text-[12.5px] text-warn">Cancel requested; the worker stops at the next stage boundary.</p>}
      {job.error && <p className="text-[12.5px] text-bad whitespace-pre-wrap" role="alert">{job.error}</p>}
      <p className="text-[12px] text-studio-mute">
        Queued {fmtDate(job.queuedAt)}
        {job.startedAt && <> · started {fmtDate(job.startedAt)}</>}
        {job.finishedAt && <> · finished {fmtDate(job.finishedAt)}</>}
        {job.workerId && <> · worker {job.workerId}</>}
      </p>
      {showLog && job.logTail && (
        <pre ref={logRef} className="max-h-48 overflow-auto bg-studio-bg border border-studio-line p-2 font-mono text-[12px] leading-snug text-studio-mute whitespace-pre-wrap">
          {job.logLength > job.logTail.length ? "…\n" : ""}
          {job.logTail}
        </pre>
      )}
      {error && <p className="text-[12.5px] text-warn">{error}</p>}
      {canCancel && active && (
        <button type="button" onClick={cancel} disabled={cancelling || job.cancelRequested} className={btn}>
          {job.cancelRequested ? "Cancel requested" : cancelling ? "Cancelling…" : "Cancel job"}
        </button>
      )}
    </div>
  );
}
