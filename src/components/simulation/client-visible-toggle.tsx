"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { cn } from "@/components/ui/cn";

/**
 * Releases / withdraws a project study to client members (PATCH /api/studies/[id] {clientVisible}).
 * Optimistic: flips immediately, rolls back and shows the server's message on failure.
 * The server enforces permissions; this control is only rendered for team members with edit rights.
 */
export function ClientVisibleToggle({ studyId, initial, studyName }: { studyId: string; initial: boolean; studyName: string }) {
  const router = useRouter();
  const [visible, setVisible] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  async function toggle() {
    const next = !visible;
    setVisible(next);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/studies/${encodeURIComponent(studyId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientVisible: next }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Request failed (${res.status})`);
      }
      startTransition(() => router.refresh());
    } catch (e) {
      setVisible(!next);
      setError(e instanceof Error ? e.message : "Could not update visibility");
    } finally {
      setBusy(false);
    }
  }

  const Icon = busy ? Loader2 : visible ? Eye : EyeOff;
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={visible}
        aria-label={`${visible ? "Withdraw" : "Release"} “${studyName}” ${visible ? "from" : "to"} client members`}
        title={visible ? "Withdraw from client" : "Release to client"}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12.5px] font-medium transition-colors disabled:opacity-60 max-md:h-11",
          visible ? "border-studio-cyan bg-studio-cyan text-studio-panel hover:bg-studio-text" : "border-studio-metal text-studio-text hover:border-studio-cyan hover:text-studio-cyan",
        )}
      >
        <Icon className={cn("size-3.5", busy && "animate-spin motion-reduce:animate-none")} aria-hidden />
        {visible ? "Released" : "Internal"}
      </button>
      {error && (
        <span role="alert" className="text-[12.5px] text-bad max-w-[220px]">
          {error}
        </span>
      )}
    </div>
  );
}
