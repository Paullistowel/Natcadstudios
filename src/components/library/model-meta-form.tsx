"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { DISCIPLINES, INDUSTRIES, OWNERSHIP } from "@/lib/taxonomy";
import { useSheet } from "@/components/app/ui/dialog";
import { useToast } from "@/components/app/ui/toast";
import { VISIBILITY } from "@/lib/models/types";
import type { ModelDTO } from "@/lib/models/dto";

type Issue = { path: string; message: string };

/** Metadata editor → PATCH /api/models/[id]. Authorisation and validation are enforced by the API. */
export function ModelMetaForm({ model, isAdmin }: { model: ModelDTO; isAdmin: boolean }) {
  const router = useRouter();
  const sheet = useSheet();
  const toast = useToast();
  const uid = useId();
  const id = (k: string) => `${uid}-${k}`;
  const [ownership, setOwnership] = useState(model.ownership);
  const [visibility, setVisibility] = useState(model.visibility);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [saved, setSaved] = useState(false);

  const needsLicence = ownership === "LICENSED_THIRD_PARTY" || ownership === "OPEN_SOURCE";
  const issueFor = (p: string) => issues.find((i) => i.path === p || i.path.startsWith(`${p}.`))?.message;
  const showPublic = isAdmin || model.visibility === "PUBLIC";
  const industryKnown = !model.industry || INDUSTRIES.some((i) => i.slug === model.industry);
  const disciplineKnown = !model.discipline || (DISCIPLINES as readonly string[]).includes(model.discipline);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setIssues([]);
    setSaved(false);
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => String(fd.get(k) ?? "").trim();
    const body = {
      name: s("name"),
      description: s("description") || null,
      industry: s("industry") || null,
      discipline: s("discipline") || null,
      componentType: s("componentType") || null,
      ownership,
      licence: s("licence") || null,
      attribution: s("attribution") || null,
      sourceUrl: s("sourceUrl") || null,
      visibility,
      tags: [...new Set(s("tags").split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 20),
    };
    try {
      const res = await fetch(`/api/models/${encodeURIComponent(model.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; details?: unknown };
      if (!res.ok) {
        setError(data.error ?? `Save failed (${res.status})`);
        if (Array.isArray(data.details)) setIssues(data.details.filter((d): d is Issue => !!d && typeof d === "object" && typeof (d as Issue).path === "string"));
        return;
      }
      setSaved(true);
      toast.push({ tone: "ok", title: "Model details saved" });
      sheet?.close();
      router.refresh();
    } catch {
      setError("Network error. Changes were not saved.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" onChange={() => setSaved(false)}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field tone="studio" label="Name" required htmlFor={id("name")} error={issueFor("name")}>
          <Input tone="studio" id={id("name")} name="name" defaultValue={model.name} maxLength={140} required aria-invalid={!!issueFor("name")} />
        </Field>
        <Field tone="studio" label="Component type" htmlFor={id("componentType")} error={issueFor("componentType")}>
          <Input tone="studio" id={id("componentType")} name="componentType" defaultValue={model.componentType ?? ""} maxLength={80} />
        </Field>
        <Field tone="studio" label="Industry" htmlFor={id("industry")} error={issueFor("industry")}>
          <Select tone="studio" id={id("industry")} name="industry" defaultValue={model.industry ?? ""}>
            <option value="">Not set</option>
            {!industryKnown && <option value={model.industry!}>{model.industry}</option>}
            {INDUSTRIES.map((i) => (
              <option key={i.slug} value={i.slug}>
                {i.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field tone="studio" label="Discipline" htmlFor={id("discipline")} error={issueFor("discipline")}>
          <Select tone="studio" id={id("discipline")} name="discipline" defaultValue={model.discipline ?? ""}>
            <option value="">Not set</option>
            {!disciplineKnown && <option value={model.discipline!}>{model.discipline}</option>}
            {DISCIPLINES.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
        </Field>
        <Field tone="studio" label="Description" htmlFor={id("description")} className="md:col-span-2" error={issueFor("description")}>
          <Textarea tone="studio" id={id("description")} name="description" rows={3} defaultValue={model.description ?? ""} maxLength={4000} />
        </Field>
        <Field tone="studio" label="Tags" htmlFor={id("tags")} hint="Comma separated" className="md:col-span-2" error={issueFor("tags")}>
          <Input tone="studio" id={id("tags")} name="tags" defaultValue={model.tags.join(", ")} maxLength={900} />
        </Field>
        <Field tone="studio" label="Ownership" required htmlFor={id("ownership")} error={issueFor("ownership")}>
          <Select tone="studio" id={id("ownership")} value={ownership} onChange={(e) => setOwnership(e.target.value)}>
            {Object.entries(OWNERSHIP).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          tone="studio"
          label="Visibility"
          required
          htmlFor={id("visibility")}
          error={issueFor("visibility")}
          hint={visibility === "PUBLIC" ? "Visible to anyone, signed in or not." : undefined}
        >
          <Select tone="studio" id={id("visibility")} value={visibility} onChange={(e) => setVisibility(e.target.value)}>
            <option value="PRIVATE">{VISIBILITY.PRIVATE}</option>
            {model.projectId && <option value="PROJECT">{VISIBILITY.PROJECT}</option>}
            {showPublic && <option value="PUBLIC">{VISIBILITY.PUBLIC}</option>}
          </Select>
        </Field>
        <Field tone="studio" label="Licence" required={needsLicence} htmlFor={id("licence")} error={issueFor("licence")}>
          <Input tone="studio" id={id("licence")} name="licence" defaultValue={model.licence ?? ""} maxLength={200} aria-invalid={!!issueFor("licence")} />
        </Field>
        <Field tone="studio" label="Source URL" required={needsLicence} htmlFor={id("sourceUrl")} error={issueFor("sourceUrl")}>
          <Input tone="studio" id={id("sourceUrl")} name="sourceUrl" type="url" placeholder="https://" defaultValue={model.sourceUrl ?? ""} maxLength={500} aria-invalid={!!issueFor("sourceUrl")} />
        </Field>
        <Field tone="studio" label="Attribution" required={needsLicence} htmlFor={id("attribution")} className="md:col-span-2" error={issueFor("attribution")}>
          <Input tone="studio" id={id("attribution")} name="attribution" defaultValue={model.attribution ?? ""} maxLength={500} aria-invalid={!!issueFor("attribution")} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="studio" size="sm" disabled={pending}>
          {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
          {pending ? "Saving" : "Save details"}
        </Button>
        <p aria-live="polite" className="text-[12px]">
          {error ? (
            <span className="text-bad">{error}</span>
          ) : saved ? (
            <span className="inline-flex items-center gap-1 text-ok">
              <Check className="size-3.5" aria-hidden /> Saved
            </span>
          ) : null}
        </p>
      </div>
    </form>
  );
}
