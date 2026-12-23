"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { StatusBadge } from "@/components/ui/status";
import { cn } from "@/components/ui/cn";
import { DISCIPLINES, INDUSTRIES, OWNERSHIP } from "@/lib/taxonomy";
import { MB, UPLOAD_POLICIES, cadFormatOf, checkUpload } from "@/lib/storage/policy";
import { VISIBILITY, isBrepFormat } from "@/lib/models/types";
import type { RevisionDTO } from "@/lib/models/dto";

export type UploadProject = { id: string; code: string; name: string };

type Issue = { path: string; message: string };
type ApiResponse = { error?: string; details?: Issue[] | unknown; revision?: RevisionDTO; model?: { id: string; slug: string; name: string } };
type Phase = "idle" | "uploading" | "processing" | "done" | "error";

const POLICY = UPLOAD_POLICIES.MODEL_SOURCE;
const ACCEPT = POLICY.extensions.map((e) => `.${e}`).join(",");
const POLL_MS = 2000;
const TERMINAL = new Set(["READY", "FAILED"]);

function fmtBytes(n: number) {
  if (n >= MB) return `${(n / MB).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

function asIssues(v: unknown): Issue[] {
  if (!Array.isArray(v)) return [];
  return v.filter((i): i is Issue => !!i && typeof i === "object" && typeof (i as Issue).path === "string" && typeof (i as Issue).message === "string");
}

/** Multipart POST with upload progress (fetch has no upload progress events). */
function postMultipart(url: string, body: FormData, onProgress: (pct: number) => void, xhrRef: React.RefObject<XMLHttpRequest | null>): Promise<{ status: number; data: ApiResponse }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", url);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data: ApiResponse = {};
      try {
        data = JSON.parse(xhr.responseText) as ApiResponse;
      } catch {
        data = { error: `Unexpected response (${xhr.status})` };
      }
      resolve({ status: xhr.status, data });
    };
    xhr.onerror = () => resolve({ status: 0, data: { error: "Network error. The upload did not complete." } });
    xhr.onabort = () => resolve({ status: 0, data: { error: "Upload cancelled." } });
    xhr.send(body);
  });
}

/**
 * CAD source upload: creates a model (POST /api/models) or a new revision of an existing model
 * (POST /api/models/[id]/revisions), then polls the revision until the engine worker marks it READY or FAILED.
 * The client-side checks are a convenience only; the API re-validates everything.
 */
export function ModelUpload({
  modelId,
  projects = [],
  allowLibrary = true,
  defaultProjectId = "",
  lockProject = false,
  isAdmin = false,
  className,
}: {
  /** When set, uploads a new revision of this model instead of creating a model. */
  modelId?: string;
  /** Projects in which the user may create models (project edit access). */
  projects?: UploadProject[];
  /** Whether a library (project-less) model may be created — ADMIN / ENGINEER only. */
  allowLibrary?: boolean;
  defaultProjectId?: string;
  lockProject?: boolean;
  isAdmin?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const uid = useId();
  const id = (k: string) => `${uid}-${k}`;
  const revisionMode = Boolean(modelId);

  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aliveRef = useRef(true);

  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [name, setName] = useState("");
  const [projectId, setProjectId] = useState(defaultProjectId || (allowLibrary ? "" : projects[0]?.id ?? ""));
  const [ownership, setOwnership] = useState<keyof typeof OWNERSHIP>(defaultProjectId || !allowLibrary ? "CLIENT_OWNED" : "NATCAD_OWNED");
  const [ownershipTouched, setOwnershipTouched] = useState(false);
  const [visibility, setVisibility] = useState<keyof typeof VISIBILITY>("PRIVATE");

  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [revision, setRevision] = useState<RevisionDTO | null>(null);
  const [model, setModel] = useState<{ id: string; slug: string; name: string } | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);

  const needsLicence = ownership === "LICENSED_THIRD_PARTY" || ownership === "OPEN_SOURCE";
  const busy = phase === "uploading";

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (pollRef.current) clearTimeout(pollRef.current);
      xhrRef.current?.abort();
    };
  }, []);

  // PROJECT visibility only makes sense for a project model.
  useEffect(() => {
    if (!projectId && visibility === "PROJECT") setVisibility("PRIVATE");
  }, [projectId, visibility]);

  const issueFor = (path: string) => issues.find((i) => i.path === path)?.message;

  const pickFile = useCallback(
    (f: File | null | undefined) => {
      setError(null);
      if (!f) return;
      const problem = checkUpload("MODEL_SOURCE", f.name, f.size) ?? (cadFormatOf(f.name) ? null : "Unsupported CAD format.");
      if (problem) {
        setFile(null);
        setFileError(`${f.name}: ${problem}`);
        return;
      }
      setFileError(null);
      setFile(f);
      if (!revisionMode && !name) setName(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 140));
    },
    [name, revisionMode],
  );

  const poll = useCallback(
    async (revisionId: string) => {
      if (!aliveRef.current) return;
      try {
        const res = await fetch(`/api/revisions/${revisionId}`, { credentials: "same-origin", cache: "no-store" });
        const data = (await res.json().catch(() => ({}))) as ApiResponse;
        if (!aliveRef.current) return;
        if (!res.ok || !data.revision) {
          setPollError(data.error ?? `Status check failed (${res.status}). Retrying…`);
        } else {
          setPollError(null);
          setRevision(data.revision);
          if (TERMINAL.has(data.revision.status)) {
            setPhase("done");
            router.refresh();
            return;
          }
        }
      } catch {
        if (aliveRef.current) setPollError("Network error while checking status. Retrying…");
      }
      if (aliveRef.current) pollRef.current = setTimeout(() => void poll(revisionId), POLL_MS);
    },
    [router],
  );

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setIssues([]);
    if (!file) {
      setFileError("Choose a CAD file to upload.");
      return;
    }
    const fd = new FormData(e.currentTarget);
    fd.set("file", file);
    if (!revisionMode) {
      // Client-side cross-field checks (mirrors modelMetaIssues; the server enforces them again).
      const local: Issue[] = [];
      if (String(fd.get("name") ?? "").trim().length < 2) local.push({ path: "name", message: "Name is required" });
      if (needsLicence) {
        if (!String(fd.get("licence") ?? "").trim()) local.push({ path: "licence", message: "Licence is required for third-party and open-source models." });
        if (!String(fd.get("attribution") ?? "").trim()) local.push({ path: "attribution", message: "Attribution is required for third-party and open-source models." });
        if (!String(fd.get("sourceUrl") ?? "").trim()) local.push({ path: "sourceUrl", message: "Source URL is required for third-party and open-source models." });
      }
      if (local.length) {
        setIssues(local);
        setError("Please check the highlighted fields.");
        return;
      }
      if (!projectId) fd.delete("projectId");
    }

    setPhase("uploading");
    setProgress(0);
    setRevision(null);
    setModel(null);
    const url = revisionMode ? `/api/models/${encodeURIComponent(modelId!)}/revisions` : "/api/models";
    const { status, data } = await postMultipart(url, fd, setProgress, xhrRef);
    xhrRef.current = null;
    if (!aliveRef.current) return;
    if (status < 200 || status >= 300 || !data.revision) {
      setPhase("error");
      setIssues(asIssues(data.details));
      setError(data.error ?? `Upload failed (${status || "network"})`);
      return;
    }
    setRevision(data.revision);
    if (data.model) setModel(data.model);
    setPhase("processing");
    router.refresh();
    pollRef.current = setTimeout(() => void poll(data.revision!.id), POLL_MS);
  }

  function reset() {
    if (pollRef.current) clearTimeout(pollRef.current);
    setPhase("idle");
    setFile(null);
    setFileError(null);
    setRevision(null);
    setModel(null);
    setError(null);
    setIssues([]);
    setPollError(null);
    setProgress(0);
    if (!revisionMode) setName("");
    if (inputRef.current) inputRef.current.value = "";
  }

  // ── After upload: live processing status ────────────────────
  if (revision && (phase === "processing" || phase === "done")) {
    const status = revision.status;
    const modelHref = model ? `/app/library/${model.id}` : modelId ? `/app/library/${modelId}` : null;
    return (
      <div className={cn("space-y-4", className)}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[12.5px] text-studio-mute">R{revision.revision} {revision.sourceFormat}</p>
            <p className="mt-1 text-[17px] font-medium">{model?.name ?? revision.label ?? "Uploaded source"}</p>
          </div>
          <div aria-live="polite" role="status">
            <StatusBadge status={status} />
          </div>
        </div>
        {status === "UPLOADED" && (
          <p className="text-[12.5px] text-studio-mute">
            Queued. Processing starts when an engine worker is free.
          </p>
        )}
        {status === "PROCESSING" && <p className="text-[12.5px] text-studio-mute">Processing geometry.</p>}
        {status === "READY" && (
          <p className="text-[12.5px] text-studio-mute">
            Processed{revision.triangleCount != null ? `: ${revision.triangleCount.toLocaleString("en-GB")} triangles` : ""}.
            {revision.feaEligible ? " FEA eligible." : isBrepFormat(revision.sourceFormat) ? " Not FEA eligible. See integrity checks." : " Mesh source: view only, not FEA eligible."}
          </p>
        )}
        {status === "FAILED" && (
          <div>
            <p className="text-[12.5px] text-bad">Processing failed. Processing log:</p>
            <pre className="mt-2 max-h-64 overflow-auto bg-studio-raised p-3 font-mono text-[12px] leading-relaxed text-studio-text whitespace-pre-wrap">
              {revision.processingLog || "No log was recorded."}
            </pre>
          </div>
        )}
        {pollError && <p className="text-[12px] text-warn">{pollError}</p>}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {modelHref && (
            <Link href={modelHref} className="text-[13px] font-medium text-studio-cyan hover:underline">
              Open model record
            </Link>
          )}
          <Button type="button" size="sm" variant="studio-ghost" onClick={reset}>
            Upload another
          </Button>
        </div>
      </div>
    );
  }

  const projectChosen = Boolean(projectId);

  return (
    <form onSubmit={onSubmit} noValidate className={cn("space-y-5", className)} aria-busy={busy}>
      <div>
        <div
          role="button"
          tabIndex={busy ? -1 : 0}
          aria-label={file ? `Selected file ${file.name}. Press Enter to choose a different file.` : "Choose a CAD file, or drop one here"}
          aria-describedby={id("drop-hint")}
          aria-disabled={busy}
          onClick={() => !busy && inputRef.current?.click()}
          onKeyDown={(e) => {
            if (busy) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (!busy) pickFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex items-center gap-4 cursor-pointer rounded-[18px] border border-dashed px-5 py-7 transition-colors",
            dragOver ? "border-studio-cyan bg-studio-cyan/10" : "border-studio-metal hover:border-studio-cyan",
            fileError && "border-bad/70",
          )}
        >
          <FileUp className="size-5 text-studio-cyan shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            {file ? (
              <p className="text-[13px] text-studio-text truncate">
                <span className="font-mono">{file.name}</span>
                <span className="text-studio-mute"> · {fmtBytes(file.size)} · {cadFormatOf(file.name)}</span>
              </p>
            ) : (
              <p className="text-[15px] font-medium">Drop a CAD file, or choose one</p>
            )}
            <p id={id("drop-hint")} className="mt-1 text-[12.5px] text-studio-mute">
              {POLICY.extensions.map((e) => e.toUpperCase()).join(", ")}. Up to {Math.round(POLICY.maxBytes / MB)} MB
            </p>
          </div>
          {file && !busy && (
            <button
              type="button"
              aria-label="Remove selected file"
              className="grid size-9 place-items-center rounded-full text-studio-mute hover:bg-studio-raised hover:text-studio-text max-md:size-11"
              onClick={(e) => {
                e.stopPropagation();
                setFile(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>
        <input ref={inputRef} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => pickFile(e.target.files?.[0])} />
        {fileError && (
          <p className="text-xs text-bad mt-1.5" role="alert">
            {fileError}
          </p>
        )}
      </div>

      {!revisionMode && (
        <div className="grid gap-4 md:grid-cols-2">
          <Field tone="studio" label="Name" required htmlFor={id("name")} error={issueFor("name")}>
            <Input tone="studio" id={id("name")} name="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={140} required aria-invalid={!!issueFor("name")} />
          </Field>
          <Field tone="studio" label="Project" htmlFor={id("project")}>
            <Select
              tone="studio"
              id={id("project")}
              name="projectId"
              value={projectId}
              disabled={lockProject}
              onChange={(e) => {
                setProjectId(e.target.value);
                if (!ownershipTouched) setOwnership(e.target.value ? "CLIENT_OWNED" : "NATCAD_OWNED");
              }}
            >
              {allowLibrary && <option value="">Library only</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} {p.name}
                </option>
              ))}
            </Select>
            {lockProject && <input type="hidden" name="projectId" value={projectId} />}
          </Field>
          <Field tone="studio" label="Industry" htmlFor={id("industry")}>
            <Select tone="studio" id={id("industry")} name="industry" defaultValue="">
              <option value="">Not set</option>
              {INDUSTRIES.map((i) => (
                <option key={i.slug} value={i.slug}>
                  {i.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field tone="studio" label="Discipline" htmlFor={id("discipline")}>
            <Select tone="studio" id={id("discipline")} name="discipline" defaultValue="">
              <option value="">Not set</option>
              {DISCIPLINES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
          <Field tone="studio" label="Component type" htmlFor={id("componentType")} error={issueFor("componentType")}>
            <Input tone="studio" id={id("componentType")} name="componentType" maxLength={80} />
          </Field>
          <Field tone="studio" label="Tags" htmlFor={id("tags")} hint="Comma separated" error={issueFor("tags")}>
            <Input tone="studio" id={id("tags")} name="tags" maxLength={600} />
          </Field>
          <Field tone="studio" label="Description" htmlFor={id("description")} className="md:col-span-2" error={issueFor("description")}>
            <Textarea tone="studio" id={id("description")} name="description" rows={2} maxLength={4000} />
          </Field>
          <Field tone="studio" label="Ownership" required htmlFor={id("ownership")} error={issueFor("ownership")}>
            <Select
              tone="studio"
              id={id("ownership")}
              name="ownership"
              value={ownership}
              onChange={(e) => {
                setOwnership(e.target.value as keyof typeof OWNERSHIP);
                setOwnershipTouched(true);
              }}
            >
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
            <Select tone="studio" id={id("visibility")} name="visibility" value={visibility} onChange={(e) => setVisibility(e.target.value as keyof typeof VISIBILITY)}>
              <option value="PRIVATE">{VISIBILITY.PRIVATE}</option>
              {projectChosen && <option value="PROJECT">{VISIBILITY.PROJECT}</option>}
              {isAdmin && <option value="PUBLIC">{VISIBILITY.PUBLIC}</option>}
            </Select>
          </Field>
          {needsLicence && (
            <>
              <Field tone="studio" label="Licence" required htmlFor={id("licence")} error={issueFor("licence")} hint="e.g. CC BY 4.0">
                <Input tone="studio" id={id("licence")} name="licence" maxLength={200} aria-invalid={!!issueFor("licence")} />
              </Field>
              <Field tone="studio" label="Source URL" required htmlFor={id("sourceUrl")} error={issueFor("sourceUrl")}>
                <Input tone="studio" id={id("sourceUrl")} name="sourceUrl" type="url" maxLength={500} placeholder="https://" aria-invalid={!!issueFor("sourceUrl")} />
              </Field>
              <Field tone="studio" label="Attribution" required htmlFor={id("attribution")} className="md:col-span-2" error={issueFor("attribution")}>
                <Input tone="studio" id={id("attribution")} name="attribution" maxLength={500} aria-invalid={!!issueFor("attribution")} />
              </Field>
            </>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Field tone="studio" label="Revision label" htmlFor={id("label")} error={issueFor("label")}>
          <Input tone="studio" id={id("label")} name="label" maxLength={120} />
        </Field>
        <Field tone="studio" label="Change note" htmlFor={id("changeNote")} error={issueFor("changeNote")}>
          <Input tone="studio" id={id("changeNote")} name="changeNote" maxLength={2000} />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="studio" size="sm" disabled={busy}>
          {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <FileUp className="size-3.5" aria-hidden />}
          {busy ? "Uploading…" : revisionMode ? "Upload revision" : "Upload model"}
        </Button>
        {busy && (
          <>
            <div className="flex items-center gap-3 min-w-[160px]">
              <div className="h-1 flex-1 bg-studio-line overflow-hidden" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                <div className="h-full bg-studio-cyan" style={{ width: `${progress}%` }} />
              </div>
              <span className="font-mono text-[12.5px] text-studio-mute tabular-nums">{progress}%</span>
            </div>
            <button type="button" className="text-[12px] text-studio-mute hover:text-studio-text" onClick={() => xhrRef.current?.abort()}>
              Cancel
            </button>
          </>
        )}
        <p aria-live="polite" className="text-[12px] text-bad">
          {error && !busy ? error : ""}
        </p>
      </div>
    </form>
  );
}
