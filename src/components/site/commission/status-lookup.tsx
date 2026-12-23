"use client";

import { useState } from "react";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/brand/glass";
import { REFERENCE_RE } from "./schema";

type Result = { reference: string; status: string; help: string };

export function StatusLookup({ initialRef = "" }: { initialRef?: string }) {
  const [reference, setReference] = useState(initialRef);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setResult(null);
    const ref = reference.trim().toUpperCase();
    if (!REFERENCE_RE.test(ref)) return setError("References look like NCS-2026-AB3CDE.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter the email address you submitted with.");
    setPending(true);
    setError(null);
    const res = await fetch("/api/public/enquiry-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference: ref, email: email.trim() }),
    }).catch(() => null);
    setPending(false);
    if (!res) return setError("Network error — please try again.");
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return setError(body.error ?? "Lookup failed. Please try again.");
    setResult(body as Result);
  }

  return (
    <Glass className="w-full max-w-[460px] p-6 lg:p-8">
      <form onSubmit={onSubmit} noValidate className="grid gap-6">
        <div>
          <label htmlFor="s-ref" className="text-[14px]">Enquiry reference</label>
          <input id="s-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="NCS-2026-AB3CDE" autoComplete="off" spellCheck={false} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? "s-err" : undefined} className="mt-1 h-14 w-full border-b border-current bg-transparent font-mono text-[clamp(1.25rem,1.9vw,1.7rem)] uppercase tracking-[-0.02em] placeholder:text-current placeholder:opacity-55" />
        </div>
        <div>
          <label htmlFor="s-email" className="text-[14px]">Email address</label>
          <input id="s-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="mt-1 h-12 w-full border-b border-current bg-transparent text-[18px]" />
        </div>
        {error && <p id="s-err" role="alert" className="flex items-start gap-2 text-[14px] text-bad"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{error}</p>}
        <Button type="submit" size="lg" variant="inverse" disabled={pending} className="justify-self-start">{pending ? <><Loader2 className="size-4 animate-spin" aria-hidden /> Checking</> : <>Check status <ArrowRight className="size-4" aria-hidden /></>}</Button>
      </form>
      <div aria-live="polite">
        {result && (
          <div className="mt-7 border-t border-current/25 pt-5">
            <p className="font-mono text-[13px]">{result.reference}</p>
            <p className="mt-2 text-[clamp(2.1rem,3.4vw,3.4rem)] font-medium leading-[0.92] tracking-[-0.055em]">{result.status}</p>
            {result.help && <p className="mt-3 text-[15px] leading-[1.45]">{result.help}</p>}
          </div>
        )}
      </div>
    </Glass>
  );
}
