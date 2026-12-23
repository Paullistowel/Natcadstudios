"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EASE, gsap, useGSAP, whenMotionOK } from "@/lib/motion";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, FileText, Loader2, Trash2, UploadCloud, Check, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/components/ui/cn";
import { BUDGET_RANGES, DISCIPLINES, INDUSTRIES, PROJECT_CATEGORIES, industryName } from "@/lib/taxonomy";
import { checkUpload, MB, UPLOAD_POLICIES } from "@/lib/storage/policy";
import { FILM } from "@/content/film";
import { FilmLoop } from "@/components/brand/film-loop";
import { Glass } from "@/components/brand/glass";
import { enquirySchema, FIELD_LABELS, HONEYPOT } from "./schema";

type Values = {
  projectName: string; organisation: string; contactName: string; email: string; phone: string;
  industry: string; discipline: string; category: string; problem: string; description: string;
  modellingWork: string; simulationWork: string; testingWork: string; materialsConditions: string;
  deadline: string; budgetRange: string; deliverables: string; notes: string; consent: boolean;
};
type Key = keyof Values;

const EMPTY: Values = {
  projectName: "", organisation: "", contactName: "", email: "", phone: "", industry: "", discipline: "", category: "",
  problem: "", description: "", modellingWork: "", simulationWork: "", testingWork: "", materialsConditions: "",
  deadline: "", budgetRange: "", deliverables: "", notes: "", consent: false,
};

const STEPS: { key: string; title: string; lede: string; fields: Key[] }[] = [
  { key: "contact", title: "Contact", lede: "The person we should contact about this brief.", fields: ["contactName", "email", "organisation", "phone"] },
  { key: "project", title: "Project", lede: "The problem to be solved and the context around it.", fields: ["projectName", "industry", "discipline", "category", "problem", "description"] },
  { key: "scope", title: "Engineering scope", lede: "The work you expect to need. Leave a field blank if you are unsure; it will be covered in the consultation.", fields: ["modellingWork", "simulationWork", "testingWork", "materialsConditions"] },
  { key: "logistics", title: "Timing & deliverables", lede: "Constraints that affect the plan.", fields: ["deadline", "budgetRange", "deliverables", "notes"] },
  { key: "files", title: "Reference files", lede: "Drawings, CAD, sketches, photographs or documents.", fields: [] },
  { key: "review", title: "Review & submit", lede: "Check your brief before sending it.", fields: ["consent"] },
];

const DRAFT_KEY = "ncs:commission-draft:v1";
const POLICY = UPLOAD_POLICIES.ENQUIRY_REFERENCE;
const ACCEPT = POLICY.extensions.map((e) => `.${e}`).join(",");

/** Light glass for form fields over film. Status colours are restated because the surrounding theme is dark. */
const GLASS_FORM = "glass [--glass-fill:rgb(240_244_248/0.86)] [--glass-line:rgb(255_255_255/0.8)] [--glass-text:#0b1218] [--accent:#8a1626] [--ok:#1f7350] [--warn:#8a6100] [--bad:#b93a10] [--plate:#ffffff]";

const formatBytes = (n: number) => (n >= MB ? `${(n / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function validate(values: Values, fields: Key[]) {
  const shape = Object.fromEntries(fields.map((f) => [f, true])) as Partial<Record<Key, true>>;
  const res = enquirySchema.pick(shape as never).safeParse(values);
  const errors: Partial<Record<Key, string>> = {};
  if (!res.success) for (const i of res.error.issues) errors[i.path[0] as Key] ??= i.message;
  return errors;
}

export function CommissionForm({ signedInAs }: { signedInAs?: { name: string; email: string; organisation: string | null } | null }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [restored, setRestored] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [honeypot, setHoneypot] = useState("");
  const loaded = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Restore draft (text only — files can't be persisted in the browser).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as { values?: Partial<Values>; step?: number };
        if (d.values && Object.values(d.values).some((v) => typeof v === "string" && v.trim() !== "")) {
          setValues((v) => ({ ...v, ...d.values, consent: false }));
          setRestored(true);
          if (typeof d.step === "number") setStep(Math.min(Math.max(0, d.step), STEPS.length - 2));
        }
      } else if (signedInAs) {
        setValues((v) => ({ ...v, contactName: signedInAs.name, email: signedInAs.email, organisation: signedInAs.organisation ?? "" }));
      }
    } catch {
      /* ignore unreadable drafts */
    }
    loaded.current = true;
  }, [signedInAs]);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      const { consent: _c, ...rest } = values;
      void _c;
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ values: rest, step, savedAt: Date.now() }));
    } catch {
      /* storage unavailable */
    }
  }, [values, step]);

  const set = (k: Key) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const v = e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value;
    setValues((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((s) => ({ ...s, [k]: undefined }));
  };

  const goto = (i: number) => {
    setStep(i);
    setSubmitError(null);
    requestAnimationFrame(() => {
      headingRef.current?.focus({ preventScroll: true });
      headingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const next = () => {
    const errs = validate(values, STEPS[step].fields);
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = Object.keys(errs)[0];
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    goto(step + 1);
  };

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list);
    const problems: string[] = [];
    const accepted: File[] = [];
    for (const f of incoming) {
      const p = checkUpload("ENQUIRY_REFERENCE", f.name, f.size);
      if (p) {
        problems.push(`${f.name}: ${p}`);
        continue;
      }
      if (files.some((x) => x.name === f.name && x.size === f.size) || accepted.some((x) => x.name === f.name && x.size === f.size)) {
        problems.push(`${f.name}: already added`);
        continue;
      }
      accepted.push(f);
    }
    const room = POLICY.maxFiles - files.length;
    if (accepted.length > room) problems.push(`Only ${POLICY.maxFiles} files can be attached; ${accepted.length - Math.max(0, room)} not added.`);
    setFiles((fs) => [...fs, ...accepted.slice(0, Math.max(0, room))]);
    setFileErrors(problems);
  }

  async function submit() {
    const all = validate(values, STEPS.flatMap((s) => s.fields));
    setErrors(all);
    if (Object.keys(all).length) {
      const firstStep = STEPS.findIndex((s) => s.fields.some((f) => all[f]));
      setSubmitError("Some details need attention before you can submit.");
      if (firstStep >= 0 && firstStep !== step) goto(firstStep);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.append(k, typeof v === "boolean" ? String(v) : v);
    fd.append(HONEYPOT, honeypot);
    for (const f of files) fd.append("files", f, f.name);

    // XHR for upload progress on larger reference files.
    const result = await new Promise<{ status: number; body: { reference?: string; error?: string; details?: { path: string; message: string }[] } }>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/enquiries");
      xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(e.loaded / e.total);
      xhr.onload = () => {
        let body = {};
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          /* non-JSON */
        }
        resolve({ status: xhr.status, body });
      };
      xhr.onerror = () => resolve({ status: 0, body: { error: "Network error — please check your connection and try again." } });
      xhr.send(fd);
    });
    setProgress(null);

    if (result.status === 201 && result.body.reference) {
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      router.push(`/commission/submitted?ref=${encodeURIComponent(result.body.reference)}`);
      return;
    }
    setSubmitting(false);
    if (result.body.details?.length) {
      const errs: Partial<Record<Key, string>> = {};
      for (const d of result.body.details) errs[d.path as Key] ??= d.message;
      setErrors(errs);
    }
    setSubmitError(result.body.error ?? `Submission failed (${result.status || "network"}). Please try again.`);
  }

  function discardDraft() {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    setValues(EMPTY);
    setRestored(false);
    setErrors({});
    goto(0);
  }

  const totalSize = useMemo(() => files.reduce((a, f) => a + f.size, 0), [files]);
  const s = STEPS[step];
  const err = (k: Key) => errors[k];
  const common = (k: Key) => ({ id: `f-${k}`, name: k, "aria-invalid": Boolean(err(k)) || undefined });

  // ── Step transition: slide/fade in the direction of travel (motion allowed only).
  const panelRef = useRef<HTMLDivElement>(null);
  const prevStep = useRef(step);
  useGSAP(
    () => {
      const dir = step >= prevStep.current ? 1 : -1;
      const changed = step !== prevStep.current;
      prevStep.current = step;
      if (!changed) return;
      return whenMotionOK(() => {
        const els = panelRef.current?.querySelectorAll("[data-step-anim]");
        if (!els?.length) return;
        gsap.fromTo(els, { x: 48 * dir, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.75, ease: EASE.out, stagger: 0.05, clearProps: "transform,opacity,visibility" });
      });
    },
    { dependencies: [step], scope: panelRef },
  );

  return (
    <div className="bleed theme-night relative" data-header-theme="dark">
      <div className="sticky top-0 -ml-[var(--rail)] h-[100svh] overflow-hidden"><FilmLoop clip={FILM.rollout} priority controls={false} /><div aria-hidden className="absolute inset-0 bg-night/45" /></div>
      <div className="relative -mt-[100svh] grid min-h-[100svh] gap-6 px-3 pb-[calc(var(--bar)+16px)] pt-6 sm:px-8 lg:grid-cols-12 lg:gap-8 lg:px-10 lg:pb-10 lg:pt-[calc(var(--header-h)+0.25rem)]">
      <div className="max-lg:px-2 lg:col-span-5">
        <div className="lg:sticky lg:top-[calc(var(--header-h)+0.25rem)]">
          <h1 className="max-w-[9ch] text-[clamp(2.9rem,6.4vw,7.4rem)] font-medium leading-[0.86] tracking-[-0.062em] text-white">Commission a project</h1>
          <Glass className="mt-7 max-w-[360px] p-3 [--glass-fill:rgb(10_18_26/0.7)] lg:mt-12 lg:p-4">
          <nav aria-label="Brief steps">
            <ol className="flex justify-between gap-1.5 lg:block">
              {STEPS.map((st, i) => {
                const done = i < step;
                const current = i === step;
                return (
                  <li key={st.key} className="max-lg:flex-1">
                    <button
                      type="button"
                      onClick={() => (i <= step ? goto(i) : undefined)}
                      disabled={i > step}
                      aria-current={current ? "step" : undefined}
                      aria-label={`Step ${i + 1}: ${st.title}${done ? " (completed)" : ""}`}
                      className={cn("relative flex w-full items-center gap-4 rounded-full text-left text-[16px] max-lg:h-11 max-lg:px-0.5 lg:min-h-11 lg:px-4", current ? "font-medium lg:bg-white lg:text-ink" : done ? "text-white underline-offset-4 hover:underline" : "text-white/75")}
                    >
                      <span aria-hidden className={cn("h-1.5 w-full rounded-full lg:hidden", current || done ? "bg-white" : "bg-white/30")} />
                      <span className="w-4 shrink-0 font-mono text-[13px] max-lg:hidden">{done ? <Check className="size-4" aria-hidden /> : i + 1}</span>
                      <span className="max-lg:hidden">{st.title}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
          </Glass>
          <p className="mt-6 hidden text-[15px] text-white lg:block">Already submitted? <a href="/commission/status" className="underline underline-offset-4">Check enquiry status</a></p>
        </div>
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step === STEPS.length - 1) void submit();
          else next();
        }}
        className={cn(GLASS_FORM, "flex min-w-0 flex-col p-5 sm:p-8 lg:col-span-7 lg:self-start lg:p-10")}
      >
        <div ref={panelRef} className="contents">
          <header className="mb-8">
            <p data-step-anim className="text-[13px] text-ink-2">Step {step + 1} of {STEPS.length}</p>
            <h2 data-step-anim ref={headingRef} tabIndex={-1} className="mt-2 scroll-mt-10 text-[clamp(2.1rem,3.7vw,4rem)] font-medium leading-[0.95] tracking-[-0.055em] text-ink outline-none lg:scroll-mt-[calc(var(--header-h)+4rem)]">{s.title}</h2>
            <p data-step-anim className="mt-3 max-w-[52ch] text-[16px] leading-[1.5] text-ink-2">{s.lede}</p>
          </header>

          <div className="flex min-w-0 flex-1 flex-col">
            {restored && (
              <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-y border-ink py-3 text-[14px]">
                <span className="text-ink-2">Your saved draft has been restored from this browser. Reference files need to be attached again.</span>
                <button type="button" onClick={discardDraft} className="min-h-11 text-ink underline underline-offset-4 lg:min-h-0">Start over</button>
              </div>
            )}

            {/* Honeypot: visually hidden and skipped by assistive tech. */}
            <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
              <label htmlFor={HONEYPOT}>Company website</label>
              <input id={HONEYPOT} name={HONEYPOT} type="text" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
            </div>

            <div data-step-anim className="grid gap-7">
              {s.key === "contact" && (
                <div className="grid sm:grid-cols-2 gap-7">
                  <Field label={FIELD_LABELS.contactName} required htmlFor="f-contactName" error={err("contactName")}>
                    <Input {...common("contactName")} autoComplete="name" value={values.contactName} onChange={set("contactName")} />
                  </Field>
                  <Field label={FIELD_LABELS.email} required htmlFor="f-email" error={err("email")} hint="We'll send your reference here.">
                    <Input {...common("email")} type="email" autoComplete="email" value={values.email} onChange={set("email")} />
                  </Field>
                  <Field label={FIELD_LABELS.organisation} htmlFor="f-organisation" error={err("organisation")}>
                    <Input {...common("organisation")} autoComplete="organization" value={values.organisation} onChange={set("organisation")} />
                  </Field>
                  <Field label={FIELD_LABELS.phone} htmlFor="f-phone" error={err("phone")}>
                    <Input {...common("phone")} type="tel" autoComplete="tel" value={values.phone} onChange={set("phone")} />
                  </Field>
                </div>
              )}

              {s.key === "project" && (
                <>
                  <Field label={FIELD_LABELS.projectName} required htmlFor="f-projectName" error={err("projectName")} hint="A working title, e.g. “Sprayer boom hinge bracket”.">
                    <Input {...common("projectName")} value={values.projectName} onChange={set("projectName")} />
                  </Field>
                  <div className="grid sm:grid-cols-3 gap-7">
                    <Field label={FIELD_LABELS.industry} required htmlFor="f-industry" error={err("industry")}>
                      <Select {...common("industry")} value={values.industry} onChange={set("industry")}>
                        <option value="">Select…</option>
                        {INDUSTRIES.map((i) => <option key={i.slug} value={i.slug}>{i.name}</option>)}
                      </Select>
                    </Field>
                    <Field label={FIELD_LABELS.discipline} required htmlFor="f-discipline" error={err("discipline")}>
                      <Select {...common("discipline")} value={values.discipline} onChange={set("discipline")}>
                        <option value="">Select…</option>
                        {DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
                      </Select>
                    </Field>
                    <Field label={FIELD_LABELS.category} required htmlFor="f-category" error={err("category")}>
                      <Select {...common("category")} value={values.category} onChange={set("category")}>
                        <option value="">Select…</option>
                        {PROJECT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </Select>
                    </Field>
                  </div>
                  <Field label={FIELD_LABELS.problem} required htmlFor="f-problem" error={err("problem")} hint="What is not working, or what the design must achieve.">
                    <Textarea {...common("problem")} rows={4} value={values.problem} onChange={set("problem")} />
                  </Field>
                  <Field label={FIELD_LABELS.description} required htmlFor="f-description" error={err("description")} hint="Context: the product, where it sits in an assembly, how it's used and made.">
                    <Textarea {...common("description")} rows={6} value={values.description} onChange={set("description")} />
                  </Field>
                </>
              )}

              {s.key === "scope" && (
                <>
                  <Field label={FIELD_LABELS.modellingWork} htmlFor="f-modellingWork" error={err("modellingWork")} hint="New CAD, rework of existing models, reverse engineering, assemblies, drawings…">
                    <Textarea {...common("modellingWork")} value={values.modellingWork} onChange={set("modellingWork")} />
                  </Field>
                  <Field label={FIELD_LABELS.simulationWork} htmlFor="f-simulationWork" error={err("simulationWork")} hint="Structural, thermal, CFD, motion — and the load cases you know about.">
                    <Textarea {...common("simulationWork")} value={values.simulationWork} onChange={set("simulationWork")} />
                  </Field>
                  <Field label={FIELD_LABELS.testingWork} htmlFor="f-testingWork" error={err("testingWork")} hint="Test plans, physical tests, acceptance criteria, standards you need to work to.">
                    <Textarea {...common("testingWork")} value={values.testingWork} onChange={set("testingWork")} />
                  </Field>
                  <Field label={FIELD_LABELS.materialsConditions} htmlFor="f-materialsConditions" error={err("materialsConditions")} hint="Materials, loads, temperatures, environment, duty cycle.">
                    <Textarea {...common("materialsConditions")} value={values.materialsConditions} onChange={set("materialsConditions")} />
                  </Field>
                </>
              )}

              {s.key === "logistics" && (
                <>
                  <div className="grid sm:grid-cols-2 gap-7">
                    <Field label={FIELD_LABELS.deadline} htmlFor="f-deadline" error={err("deadline")} hint="A date or a description, e.g. “prototype review in March”.">
                      <Input {...common("deadline")} value={values.deadline} onChange={set("deadline")} />
                    </Field>
                    <Field label={FIELD_LABELS.budgetRange} htmlFor="f-budgetRange" error={err("budgetRange")}>
                      <Select {...common("budgetRange")} value={values.budgetRange} onChange={set("budgetRange")}>
                        <option value="">Prefer not to say</option>
                        {BUDGET_RANGES.map((b) => <option key={b} value={b}>{b}</option>)}
                      </Select>
                    </Field>
                  </div>
                  <Field label={FIELD_LABELS.deliverables} htmlFor="f-deliverables" error={err("deliverables")} hint="Native CAD, STEP, drawings, a technical report, result exports…">
                    <Textarea {...common("deliverables")} value={values.deliverables} onChange={set("deliverables")} />
                  </Field>
                  <Field label={FIELD_LABELS.notes} htmlFor="f-notes" error={err("notes")}>
                    <Textarea {...common("notes")} value={values.notes} onChange={set("notes")} />
                  </Field>
                </>
              )}

              {s.key === "files" && (
                <div>
                  <div
                    onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
                    }}
                    className={cn("rounded-[var(--r-frame)] border border-dashed p-6 transition-colors duration-200 sm:p-10", dragging ? "border-ink bg-ink text-white" : "border-ink-2 bg-paper text-ink")}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-6">
                      <p className="max-w-[14ch] text-[clamp(1.7rem,2.6vw,2.6rem)] font-medium leading-[1] tracking-[-0.045em]">{dragging ? "Release to attach" : "Drop reference files here"}</p>
                      <Button type="button" size="lg" variant={dragging ? "inverse" : "secondary"} onClick={() => inputRef.current?.click()}>Choose files <UploadCloud className="size-4" aria-hidden /></Button>
                    </div>
                    <p className={cn("mt-8 text-[13px] leading-[1.5]", dragging ? "text-white/75" : "text-ink-2")}>
                      Up to {POLICY.maxFiles} files, {Math.round(POLICY.maxBytes / MB)} MB each. Accepted: {POLICY.extensions.join(", ")}.
                    </p>
                    <input
                      ref={inputRef}
                      type="file"
                      multiple
                      accept={ACCEPT}
                      className="sr-only"
                      aria-label="Choose reference files"
                      onChange={(e) => {
                        if (e.target.files) addFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </div>
                  {fileErrors.length > 0 && (
                    <ul role="alert" className="mt-4 space-y-1 text-[13px] text-bad">
                      {fileErrors.map((m) => <li key={m} className="flex gap-2"><AlertCircle className="size-3.5 mt-0.5 shrink-0" />{m}</li>)}
                    </ul>
                  )}
                  {files.length > 0 ? (
                    <ul className="mt-6 border-t border-ink" aria-label="Attached files">
                      {files.map((f, i) => (
                        <li key={`${f.name}-${f.size}`} className="flex items-center gap-3 border-b border-line py-1">
                          <FileText className="size-4 shrink-0 text-ink" aria-hidden />
                          <span className="flex-1 min-w-0 truncate text-[14px] text-ink">{f.name}</span>
                          <span className="font-mono text-[12px] text-ink-2">{formatBytes(f.size)}</span>
                          <button
                            type="button"
                            onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))}
                            className="grid size-11 place-items-center rounded-full text-ink-2 transition-colors hover:bg-pearl hover:text-bad"
                            aria-label={`Remove ${f.name}`}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </li>
                      ))}
                      <li className="py-3 font-mono text-[11px] text-ink-2 flex justify-between"><span>{files.length} of {POLICY.maxFiles} files</span><span>{formatBytes(totalSize)}</span></li>
                    </ul>
                  ) : (
                    <p className="mt-6 text-[13px] text-ink-2">No files attached. Files are optional and can be shared later.</p>
                  )}
                  <p className="mt-6 text-[12.5px] text-ink-2 leading-relaxed">
                    Files are stored privately and are only accessible to the engineering team reviewing your enquiry. See our <a href="/privacy" className="underline underline-offset-4">data statement</a>.
                  </p>
                </div>
              )}

              {s.key === "review" && (
                <div>
                  <dl className="border-t border-ink">
                    {STEPS.slice(0, 4).map((st, si) => (
                      <div key={st.key} className="py-6 border-b border-line">
                        <div className="flex items-center justify-between mb-4">
                          <dt className="text-[17px] font-medium tracking-[-0.02em] text-ink">{st.title}</dt>
                          <button type="button" onClick={() => goto(si)} className="min-h-11 text-[14px] text-ink underline underline-offset-4 lg:min-h-0">Edit</button>
                        </div>
                        <dd className="grid gap-2.5">
                          {st.fields.map((f) => {
                            const v = values[f];
                            const shown = f === "industry" && typeof v === "string" && v ? industryName(v) : v;
                            return (
                              <div key={f} className="grid sm:grid-cols-[12rem_1fr] gap-x-4 text-[14px]">
                                <span className="text-ink-2">{FIELD_LABELS[f]}</span>
                                <span className={cn("whitespace-pre-wrap break-words", shown ? "text-ink" : "text-ink-2")}>{(shown as string) || "—"}</span>
                                {errors[f] && <span className="sm:col-start-2 text-[12px] text-bad">{errors[f]}</span>}
                              </div>
                            );
                          })}
                        </dd>
                      </div>
                    ))}
                    <div className="py-6 border-b border-line">
                      <div className="flex items-center justify-between mb-4">
                        <dt className="text-[17px] font-medium tracking-[-0.02em] text-ink">Reference files</dt>
                        <button type="button" onClick={() => goto(4)} className="min-h-11 text-[14px] text-ink underline underline-offset-4 lg:min-h-0">Edit</button>
                      </div>
                      <dd className="text-[14px] text-ink">{files.length ? files.map((f) => f.name).join(", ") : <span className="text-ink-2">None</span>}</dd>
                    </div>
                  </dl>

                  <div className="mt-8 text-[15px] leading-[1.55] text-ink-2">
                    Submitting this brief does not confirm any work, price, feasibility or deadline. An engineer will review it and contact you; a
                    quotation is only issued after review and, where needed, a consultation.
                  </div>

                  <label htmlFor="f-consent" className="mt-6 flex cursor-pointer items-start gap-4 border-y border-ink py-5">
                    <input
                      id="f-consent"
                      type="checkbox"
                      checked={values.consent}
                      onChange={set("consent")}
                      aria-invalid={Boolean(err("consent")) || undefined}
                      aria-describedby={err("consent") ? "f-consent-err" : undefined}
                      className="mt-0.5 size-5 shrink-0 accent-[var(--ink)]"
                    />
                    <span className="text-[14px] text-ink">
                      I agree that Natcadstudios may store and process the information and files in this brief to assess and respond to my enquiry, as described
                      in the <a href="/privacy" className="underline underline-offset-4" target="_blank" rel="noreferrer">data statement</a>.
                    </span>
                  </label>
                  {err("consent") && <p id="f-consent-err" role="alert" className="mt-2 flex gap-1.5 text-[12px] text-bad"><AlertCircle className="size-3.5 mt-px shrink-0" aria-hidden />{err("consent")}</p>}
                </div>
              )}
            </div>

            {submitError && (
              <p role="alert" className="mt-8 flex gap-2 items-start border-l-2 border-bad bg-bad/5 px-4 py-3 text-[14px] text-bad"><AlertCircle className="size-4 mt-0.5 shrink-0" />{submitError}</p>
            )}

            <div className="mt-auto flex items-center justify-between gap-4 pt-12">
              {step > 0 ? (
                <Button type="button" variant="ghost" onClick={() => goto(step - 1)} disabled={submitting}>
                  <ArrowLeft className="size-4" /> Back
                </Button>
              ) : (
                <span className="max-w-[24ch] text-[13px] leading-[1.4] text-ink-2">Your draft is saved in this browser as you type.</span>
              )}
              {step < STEPS.length - 1 ? (
                <Button type="submit" size="lg" data-cursor="Next">Continue <ArrowRight className="size-4" /></Button>
              ) : (
                <Button type="submit" size="lg" disabled={submitting} data-cursor="Send">
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> {progress != null && progress < 1 ? `Uploading ${Math.round(progress * 100)}%` : "Submitting…"}
                    </>
                  ) : (
                    <>Submit brief <ArrowRight className="size-4" /></>
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>
      </form>
      </div>
    </div>
  );
}
