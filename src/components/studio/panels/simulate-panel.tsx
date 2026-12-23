"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Crosshair, Plus, Trash2 } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { StatusBadge } from "@/components/ui/status";
import { useToast } from "@/components/app/ui/toast";
import type { MaterialDTO, RevisionDTO } from "@/lib/models/dto";
import {
  MAX_MODES,
  METRIC_LABELS,
  METRICS_BY_TYPE,
  PLANNED_STUDY_TYPES,
  STUDY_TYPE_LABELS,
  isImplementedType,
  type Criterion,
  type MetricKey,
  type SetupIssue,
  type StudyKind,
} from "@/lib/simulation/config";
import { allConditions, draftSchemaFor, emptyConfig, studySetupIssues, type AnyDraftConfig, type DraftConfig, type DraftThermalConfig } from "@/lib/simulation/study-input";
import { fmtDate, fmtNum } from "@/lib/models/types";
import { Explain, PageTabs, PanelSection, Segmented, More, btn, btnPrimary, btnSolid, note, studioInput } from "../ui";
import type { StudioRequirement, StudioStudy, WorkerStatus } from "../data";
import type { LoadArrow, Tool, Vec3, ViewerApi } from "../viewer/types";
import { JobMonitor } from "./job-monitor";
import { StudySummary } from "./study-summary";

/**
 * Distinct, colour-blind-aware BC colours. Static/modal: constraints cool, loads warm.
 * Thermal: sinks (fixed temperature, convection) cool, heat sources (flux, volumetric) warm.
 */
const CONSTRAINT_COLORS = ["#3b82f6", "#22c3a6", "#8b5cf6", "#0ea5e9", "#14b8a6"];
const LOAD_COLORS = ["#f97316", "#e11d48", "#eab308", "#d946ef", "#f43f5e"];

type Draft = { id: string | null; name: string; type: StudyKind; materialId: string | null; config: AnyDraftConfig; criteria: Criterion[]; assumptions: string };
type ThermalBC = DraftThermalConfig["boundaryConditions"][number];
type BC = DraftConfig["constraints"][number] | DraftConfig["loads"][number] | ThermalBC;
type BcKind = BC["type"];

const BC_KINDS: Record<StudyKind, [BcKind, string][]> = {
  STATIC_STRUCTURAL: [
    ["FIXED", "Fixed"],
    ["DISPLACEMENT", "Displacement"],
    ["FORCE", "Force"],
    ["PRESSURE", "Pressure"],
    ["GRAVITY", "Gravity"],
  ],
  THERMAL_STEADY: [
    ["TEMPERATURE", "Temperature"],
    ["CONVECTION", "Convection"],
    ["HEAT_FLUX", "Heat flux"],
    ["VOLUMETRIC_HEAT", "Volumetric heat"],
  ],
  MODAL: [
    ["FIXED", "Fixed"],
    ["DISPLACEMENT", "Displacement"],
  ],
};

const DEFAULT_CRITERION: Record<StudyKind, Criterion> = {
  STATIC_STRUCTURAL: { metric: "max_von_mises_mpa", comparator: "<=", threshold: 100, unit: "MPa", requirementId: null },
  THERMAL_STEADY: { metric: "max_temperature_c", comparator: "<=", threshold: 85, unit: "°C", requirementId: null },
  MODAL: { metric: "first_frequency_hz", comparator: ">=", threshold: 100, unit: "Hz", requirementId: null },
};

const uid = () => Math.random().toString(36).slice(2, 10);
const isSink = (t: string) => t === "TEMPERATURE" || t === "CONVECTION" || t === "FIXED" || t === "DISPLACEMENT";
const hasFacesBc = (bc: BC): bc is Extract<BC, { faces: number[] }> => "faces" in bc;

function studyKind(t: string | undefined): StudyKind {
  return t && isImplementedType(t) ? t : "STATIC_STRUCTURAL";
}

function draftFrom(s: StudioStudy | null): Draft {
  if (!s) return { id: null, name: "", type: "STATIC_STRUCTURAL", materialId: null, config: emptyConfig(), criteria: [], assumptions: "" };
  const type = studyKind(s.type);
  const cfg = draftSchemaFor(type).safeParse(s.config);
  return {
    id: s.id,
    name: s.name,
    type,
    materialId: s.materialId,
    config: cfg.success ? (cfg.data as AnyDraftConfig) : emptyConfig(type),
    criteria: Array.isArray(s.criteria) ? (s.criteria as Criterion[]) : [],
    assumptions: s.assumptions ?? "",
  };
}

/** Apply `fn` to every boundary condition of a config of any type. */
function mapBcs(cfg: AnyDraftConfig, fn: (bc: BC) => BC): AnyDraftConfig {
  if ("boundaryConditions" in cfg) return { ...cfg, boundaryConditions: cfg.boundaryConditions.map((b) => fn(b) as ThermalBC) };
  if ("loads" in cfg)
    return { ...cfg, constraints: cfg.constraints.map((c) => fn(c) as typeof c), loads: cfg.loads.map((l) => fn(l) as typeof l) };
  return { ...cfg, constraints: cfg.constraints.map((c) => fn(c) as typeof c) };
}
function filterBcs(cfg: AnyDraftConfig, keep: (bc: BC) => boolean): AnyDraftConfig {
  if ("boundaryConditions" in cfg) return { ...cfg, boundaryConditions: cfg.boundaryConditions.filter(keep) };
  if ("loads" in cfg) return { ...cfg, constraints: cfg.constraints.filter(keep), loads: cfg.loads.filter(keep) };
  return { ...cfg, constraints: cfg.constraints.filter(keep) };
}
function bcsOf(cfg: AnyDraftConfig): BC[] {
  return allConditions(cfg) as BC[];
}

export type SimOverlay = { faceColors: Map<number, string> | null; arrows: LoadArrow[] };

export function SimulatePanel({
  revision,
  studies,
  materials,
  requirements,
  worker,
  canEdit,
  isTeam,
  signedIn,
  hasFaceIds,
  allFaces,
  partCount,
  apiRef,
  facePickRef,
  tool,
  setTool,
  onOverlay,
  onRefresh,
  onOpenResults,
}: {
  revision: RevisionDTO | null;
  studies: StudioStudy[];
  materials: MaterialDTO[];
  requirements: StudioRequirement[];
  worker: WorkerStatus;
  canEdit: boolean;
  isTeam: boolean;
  signedIn: boolean;
  hasFaceIds: boolean;
  allFaces: number[];
  partCount: number;
  apiRef: React.MutableRefObject<ViewerApi | null>;
  facePickRef: React.MutableRefObject<((tag: number, additive: boolean) => void) | null>;
  tool: Tool;
  setTool: (t: Tool) => void;
  onOverlay: (o: SimOverlay) => void;
  onRefresh: () => void;
  onOpenResults: (jobId: string) => void;
}) {
  const editable = canEdit && !!revision && revision.status === "READY" && revision.feaEligible;
  const toast = useToast();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [activeBc, setActiveBc] = useState<string | null>(null);
  const [saving, setSaving] = useState<"save" | "submit" | null>(null);
  const [serverIssues, setServerIssues] = useState<SetupIssue[] | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  // ── Overlay (face colours + load arrows) for whatever study is in focus ──
  const [focusStudy, setFocusStudy] = useState<string | null>(() => studies.find((x) => x.revisionId === revision?.id)?.id ?? null);
  // Face tags are per revision: never paint another revision's study onto this geometry.
  useEffect(() => {
    setFocusStudy(studies.find((x) => x.revisionId === revision?.id)?.id ?? null);
    setEditing(null);
    setActiveBc(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision?.id]);
  const focusConfig: AnyDraftConfig | null = useMemo(() => {
    if (editing) return editing.config;
    const s = studies.find((x) => x.id === focusStudy && x.revisionId === revision?.id);
    const p = s ? draftSchemaFor(studyKind(s.type)).safeParse(s.config) : null;
    return p?.success ? (p.data as AnyDraftConfig) : null;
  }, [editing, studies, focusStudy, revision?.id]);
  const focusType: StudyKind = editing?.type ?? studyKind(studies.find((x) => x.id === focusStudy)?.type);

  const colorOf = useCallback((cfg: AnyDraftConfig, id: string) => {
    const all = bcsOf(cfg);
    const bc = all.find((b) => b.id === id);
    const sink = bc ? isSink(bc.type) : true;
    const k = all.filter((b) => isSink(b.type) === sink).findIndex((b) => b.id === id);
    const pal = sink ? CONSTRAINT_COLORS : LOAD_COLORS;
    return pal[Math.max(0, k) % pal.length];
  }, []);

  useEffect(() => {
    if (!focusConfig) return onOverlay({ faceColors: null, arrows: [] });
    const fc = new Map<number, string>();
    const all = bcsOf(focusConfig);
    // Sinks/constraints first so a source painted on the same face stays visible (matches the old static order).
    for (const b of [...all.filter((x) => isSink(x.type)), ...all.filter((x) => !isSink(x.type))])
      if (hasFacesBc(b)) for (const f of b.faces) fc.set(f, colorOf(focusConfig, b.id));
    const arrows: LoadArrow[] = [];
    for (const l of all) {
      if (!hasFacesBc(l) || l.faces.length === 0) continue;
      if (l.type !== "FORCE" && l.type !== "PRESSURE" && l.type !== "HEAT_FLUX") continue;
      const info = apiRef.current?.faceInfo(l.faces);
      if (!info) continue;
      let dir: Vec3 | null = null;
      if (l.type === "FORCE") {
        const m = Math.hypot(...l.vector);
        if (m > 0) dir = [l.vector[0] / m, l.vector[1] / m, l.vector[2] / m];
      } else {
        const v = l.type === "PRESSURE" ? l.magnitudeMpa : l.fluxWm2;
        if (v !== 0) {
          const s = v > 0 ? -1 : 1; // positive pressure / heat flux acts into the body (inward normal)
          dir = [info.normal[0] * s, info.normal[1] * s, info.normal[2] * s];
        }
      }
      if (dir) arrows.push({ id: l.id, origin: info.centroid, direction: dir, color: colorOf(focusConfig, l.id) });
    }
    onOverlay({ faceColors: fc, arrows });
  }, [focusConfig, colorOf, onOverlay, apiRef, hasFaceIds]);

  useEffect(() => () => onOverlay({ faceColors: null, arrows: [] }), [onOverlay]);

  // ── Face picking from the viewport ──
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const activeRef = useRef(activeBc);
  activeRef.current = activeBc;
  useEffect(() => {
    facePickRef.current = (tag, additive) => {
      const d = editingRef.current;
      const id = activeRef.current;
      if (!d || !id) return;
      const apply = <T extends { id: string; faces?: number[] }>(x: T): T => {
        if (x.id !== id || !x.faces) return x;
        const has = x.faces.includes(tag);
        const faces = additive ? (has ? x.faces.filter((f) => f !== tag) : [...x.faces, tag]) : has && x.faces.length === 1 ? [] : [tag];
        return { ...x, faces };
      };
      setEditing({ ...d, config: mapBcs(d.config, (b) => (hasFacesBc(b) ? apply(b) : b)) });
    };
    return () => {
      facePickRef.current = null;
    };
  }, [facePickRef]);

  // Leaving the editor or the active BC ends face picking.
  useEffect(() => {
    if ((!editing || !activeBc) && tool === "pick-faces") setTool("select");
  }, [editing, activeBc, tool, setTool]);

  const material = materials.find((m) => m.id === editing?.materialId) ?? null;
  const liveIssues = useMemo(() => {
    if (!editing || !revision) return [];
    return studySetupIssues({
      type: editing.type,
      config: editing.config,
      criteria: editing.criteria,
      material,
      revision: { status: revision.status, feaEligible: revision.feaEligible, allFaces },
      requirementIds: requirements.map((r) => r.id),
    }).issues;
  }, [editing, material, revision, allFaces, requirements]);
  const errors = liveIssues.filter((i) => i.level === "error");

  function patch(p: Partial<Draft>) {
    setEditing((d) => (d ? { ...d, ...p } : d));
    setMessage(null);
    setServerIssues(null);
  }
  function patchBc(id: string, p: Partial<BC>) {
    setEditing((d) => (d ? { ...d, config: mapBcs(d.config, (b) => (b.id === id ? ({ ...b, ...p } as BC) : b)) } : d));
  }
  function removeBc(id: string) {
    setEditing((d) => (d ? { ...d, config: filterBcs(d.config, (b) => b.id !== id) } : d));
    if (activeBc === id) setActiveBc(null);
  }
  function addBc(kind: BcKind) {
    if (!editing) return;
    const id = `${kind.toLowerCase()}-${uid()}`;
    const c = editing.config;
    let cfg: AnyDraftConfig = c;
    if ("boundaryConditions" in c) {
      const add = (b: ThermalBC) => ({ ...c, boundaryConditions: [...c.boundaryConditions, b] });
      if (kind === "TEMPERATURE") cfg = add({ id, type: "TEMPERATURE", label: "Fixed temperature", faces: [], temperatureC: 20 });
      if (kind === "CONVECTION") cfg = add({ id, type: "CONVECTION", label: "Convection to air", faces: [], hWm2K: 10, ambientC: 25 });
      if (kind === "HEAT_FLUX") cfg = add({ id, type: "HEAT_FLUX", label: "Heat flux in", faces: [], fluxWm2: 1000 });
      if (kind === "VOLUMETRIC_HEAT") cfg = add({ id, type: "VOLUMETRIC_HEAT", label: "Heat generation", qWm3: 100000 });
    } else {
      const cons = [...c.constraints];
      if (kind === "FIXED") cons.push({ id, type: "FIXED", label: "Fixed support", faces: [] });
      if (kind === "DISPLACEMENT") cons.push({ id, type: "DISPLACEMENT", label: editing.type === "MODAL" ? "Restrained components" : "Prescribed displacement", faces: [], ux: 0, uy: null, uz: null });
      if ("loads" in c) {
        const loads = [...c.loads];
        if (kind === "FORCE") loads.push({ id, type: "FORCE", label: "Force", faces: [], vector: [0, 0, -100] });
        if (kind === "PRESSURE") loads.push({ id, type: "PRESSURE", label: "Pressure", faces: [], magnitudeMpa: 1 });
        if (kind === "GRAVITY") loads.push({ id, type: "GRAVITY", label: "Gravity", vector: [0, 0, -9.81] });
        cfg = { ...c, constraints: cons, loads };
      } else cfg = { ...c, constraints: cons };
    }
    patch({ config: cfg });
    if (kind !== "GRAVITY" && kind !== "VOLUMETRIC_HEAT" && hasFaceIds) {
      setActiveBc(id);
      setTool("pick-faces");
    }
  }
  function setType(type: StudyKind) {
    setEditing((d) => {
      if (!d || d.id || d.type === type) return d;
      const autoName = /^(Static|Thermal|Modal) study \d+$/.test(d.name.trim());
      return {
        ...d,
        type,
        config: emptyConfig(type),
        criteria: [],
        name: autoName ? `${STUDY_TYPE_LABELS[type].short} study ${revStudies.length + 1}` : d.name,
      };
    });
    setActiveBc(null);
    setMessage(null);
    setServerIssues(null);
  }

  async function persist(): Promise<string | null> {
    if (!editing || !revision) return null;
    const body = {
      name: editing.name.trim(),
      materialId: editing.materialId,
      config: editing.config,
      criteria: editing.criteria,
      assumptions: editing.assumptions.trim() || null,
    };
    const res = await fetch(editing.id ? `/api/studies/${editing.id}` : "/api/studies", {
      method: editing.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editing.id ? body : { ...body, revisionId: revision.id, type: editing.type }),
    }).catch(() => null);
    if (!res) {
      setMessage({ tone: "bad", text: "Network error — study not saved." });
      toast.push({ tone: "bad", title: "Network error — study not saved." });
      return null;
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const det = Array.isArray(json.details) ? `: ${json.details.map((d: { path: string; message: string }) => `${d.path} ${d.message}`).join("; ")}` : "";
      setMessage({ tone: "bad", text: `${json.error ?? "Save failed"}${det}` });
      toast.push({ tone: "bad", title: json.error ?? "Save failed", detail: det ? det.slice(2) : undefined });
      return null;
    }
    const id = json.study.id as string;
    setEditing((d) => (d ? { ...d, id } : d));
    return id;
  }

  async function save() {
    setSaving("save");
    const id = await persist();
    setSaving(null);
    if (id) {
      setMessage({ tone: "ok", text: "Study saved." });
      toast.push({ tone: "ok", title: "Study saved." });
      onRefresh();
    }
  }

  async function submit() {
    setSaving("submit");
    const id = await persist();
    if (!id) return setSaving(null);
    const res = await fetch(`/api/studies/${id}/submit`, { method: "POST" }).catch(() => null);
    setSaving(null);
    const json = await res?.json().catch(() => ({}));
    if (!res?.ok) {
      setServerIssues(Array.isArray(json?.issues) ? json.issues : null);
      setMessage({ tone: "bad", text: json?.error ?? "Submission failed." });
      toast.push({ tone: "bad", title: json?.error ?? "Submission failed." });
      onRefresh();
      return;
    }
    setMessage({ tone: "ok", text: `Job queued · input hash ${String(json.job.inputHash).slice(0, 16)}…` });
    toast.push({ tone: "ok", title: "Job queued", detail: `Input hash ${String(json.job.inputHash).slice(0, 16)}…` });
    setEditing(null);
    setActiveBc(null);
    setFocusStudy(id);
    onRefresh();
  }

  // ── Not available / read-only explanations ──
  const header = (
    <div className="px-5 py-3.5 border-b border-studio-line space-y-1.5">
      <div className="flex flex-col-reverse gap-1.5">
        <span className="text-[12.5px] text-studio-mute leading-snug">{editing || focusStudy ? STUDY_TYPE_LABELS[focusType].physics : "Static, thermal, modal"}</span>
        <span className={cn("inline-flex items-center gap-1.5 text-[12px] whitespace-nowrap shrink-0", worker.online ? "text-ok" : "text-warn")}>
          <span className={cn("size-1.5 rounded-full", worker.online ? "bg-ok" : "bg-warn")} aria-hidden />
          {worker.online ? "Engine online" : "Engine offline"}
        </span>
      </div>
      {!worker.online && <p className="text-[12px] text-studio-mute">Jobs will queue{worker.lastSeenAt ? ` (last seen ${fmtDate(worker.lastSeenAt)})` : ""}.</p>}
    </div>
  );

  let gate: React.ReactNode = null;
  if (!signedIn)
    gate = (
      <Explain>
        Setting up simulations needs a commissioned project.{" "}
        <Link href="/commission" className="underline underline-offset-[3px] decoration-studio-metal hover:decoration-studio-text inline-flex items-center gap-0.5">
          Commission a project <ArrowUpRight className="size-3" aria-hidden />
        </Link>
      </Explain>
    );
  else if (!revision) gate = <Explain>No revision selected.</Explain>;
  else if (revision.status !== "READY") gate = <Explain tone="warn">Still processing ({revision.status.toLowerCase()}).</Explain>;
  else if (!revision.feaEligible)
    gate = (
      <Explain tone="warn">
        R{revision.revision} cannot be simulated.{" "}
        {["STEP", "IGES", "BREP"].includes(revision.sourceFormat)
          ? partCount > 1
            ? "Only single solids can be meshed; assemblies are not supported yet."
            : "The solid could not be meshed. See its integrity checks."
          : `${revision.sourceFormat} is a surface mesh. STEP, IGES or BREP is needed.`}
      </Explain>
    );
  else if (!canEdit) gate = <Explain>Read only. The engineering team sets up and runs studies.</Explain>;

  const revStudies = studies.filter((s) => s.revisionId === revision?.id);
  const otherCount = studies.length - revStudies.length;

  return (
    <>
      {header}
      {gate && <div className="px-5 py-4 border-b border-studio-line">{gate}</div>}

      {!editing && (
        <PanelSection title={`Studies on R${revision?.revision ?? "–"}`} aside={otherCount ? `${otherCount} on other revisions` : undefined}>
          {revStudies.length === 0 ? (
            <p className="text-[13px] text-studio-mute">{isTeam ? "No studies on this revision yet." : "No studies on this revision have been released."}</p>
          ) : (
            <ul className="border-t border-studio-line">
              {revStudies.map((s) => {
                const latest = s.jobs[0] ?? null;
                const succeeded = s.jobs.find((j) => j.status === "SUCCEEDED");
                const open = focusStudy === s.id;
                return (
                  <li key={s.id} className="border-b border-studio-line">
                    <button type="button" onClick={() => setFocusStudy(open ? null : s.id)} aria-expanded={open} className="w-full flex items-center justify-between gap-3 py-3 text-left">
                      <span className="min-w-0">
                        <span className="block text-[13px] text-studio-text truncate">{s.name}</span>
                        <span className="block text-[12px] text-studio-mute">
                          {STUDY_TYPE_LABELS[s.type]?.short ?? s.type} · {s.materialName ?? "No material"} · {s.jobs.length} job{s.jobs.length === 1 ? "" : "s"}
                          {isTeam && s.projectId && !s.clientVisible && " · internal"}
                        </span>
                      </span>
                      {latest ? <StatusBadge status={latest.status} /> : <span className="text-[12.5px] text-studio-mute">Draft</span>}
                    </button>
                    {open && (
                      <div className="pb-5 space-y-4">
                        <StudySummary type={s.type} config={s.config} criteria={s.criteria} material={materials.find((m) => m.id === s.materialId) ?? null} requirements={requirements} />
                        {latest && <JobMonitor initial={latest} canCancel={canEdit} showLog={isTeam} onTerminal={() => onRefresh()} />}
                        <div className="flex flex-wrap gap-2">
                          {succeeded && (
                            <button type="button" onClick={() => onOpenResults(succeeded.id)} className={btnSolid}>
                              View results
                            </button>
                          )}
                          {editable && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(draftFrom(s));
                                setMessage(null);
                              }}
                              className={btn}
                            >
                              Edit &amp; re-run
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {editable && (
            <button
              type="button"
              onClick={() => {
                setEditing({ ...draftFrom(null), name: `Static study ${revStudies.length + 1}` });
                setActiveBc(null);
                setMessage(null);
              }}
              className={cn(btnSolid, "mt-4 w-full")}
            >
              <Plus className="size-3.5" aria-hidden /> New study
            </button>
          )}
          {message && !editing && (
            <p role="status" className={cn("mt-2 text-[12.5px]", message.tone === "ok" ? "text-ok" : "text-bad")}>
              {message.text}
            </p>
          )}
        </PanelSection>
      )}

      {editing && editable && (
        <StudyEditor
          draft={editing}
          patch={patch}
          patchBc={patchBc}
          removeBc={removeBc}
          addBc={addBc}
          setType={setType}
          activeBc={activeBc}
          setActiveBc={(id) => {
            setActiveBc(id);
            setTool(id ? "pick-faces" : "select");
          }}
          picking={tool === "pick-faces"}
          colorOf={(id) => colorOf(editing.config, id)}
          materials={materials}
          requirements={requirements}
          hasFaceIds={hasFaceIds}
          apiRef={apiRef}
          issues={serverIssues ?? liveIssues}
          serverChecked={!!serverIssues}
          errors={errors.length}
          saving={saving}
          message={message}
          onSave={save}
          onSubmit={submit}
          onCancel={() => {
            setEditing(null);
            setActiveBc(null);
            setMessage(null);
            setServerIssues(null);
          }}
        />
      )}
    </>
  );
}

const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));

function NumInput({ value, onChange, label, step = "any", allowNull = false, className, placeholder }: { value: number | null; onChange: (v: number | null) => void; label: string; step?: string; allowNull?: boolean; className?: string; placeholder?: string }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => {
    const parsed = num(text);
    if (parsed !== value) setText(value == null ? "" : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      step={step}
      className={cn(studioInput, "font-mono", className)}
      value={text}
      placeholder={placeholder ?? (allowNull ? "free" : "0")}
      onChange={(e) => {
        setText(e.target.value);
        const v = num(e.target.value);
        if (v !== null || allowNull) onChange(v);
      }}
    />
  );
}

type Step = "study" | "conditions" | "mesh" | "criteria" | "check";

function StudyEditor(props: {
  draft: Draft;
  patch: (p: Partial<Draft>) => void;
  patchBc: (id: string, p: Partial<BC>) => void;
  removeBc: (id: string) => void;
  addBc: (k: BcKind) => void;
  setType: (t: StudyKind) => void;
  activeBc: string | null;
  setActiveBc: (id: string | null) => void;
  picking: boolean;
  colorOf: (id: string) => string;
  materials: MaterialDTO[];
  requirements: StudioRequirement[];
  hasFaceIds: boolean;
  apiRef: React.MutableRefObject<ViewerApi | null>;
  issues: SetupIssue[];
  serverChecked: boolean;
  errors: number;
  saving: "save" | "submit" | null;
  message: { tone: "ok" | "bad"; text: string } | null;
  onSave: () => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const { draft, patch, patchBc } = props;
  const material = props.materials.find((m) => m.id === draft.materialId) ?? null;
  const bcs: BC[] = bcsOf(draft.config);
  const type = draft.type;
  const metrics = METRICS_BY_TYPE[type];
  const cfg = draft.config;
  const units = type === "THERMAL_STEADY" ? "Geometry mm · T °C · q W/m² · h W/m²·K · Q W/m³" : "Units: mm · N · MPa.";

  function setForceDirection(id: string, faces: number[], magnitude: number, dir: string) {
    let v: Vec3 = [0, 0, 0];
    const axes: Record<string, Vec3> = { "+X": [1, 0, 0], "-X": [-1, 0, 0], "+Y": [0, 1, 0], "-Y": [0, -1, 0], "+Z": [0, 0, 1], "-Z": [0, 0, -1] };
    if (axes[dir]) v = axes[dir];
    else {
      const info = props.apiRef.current?.faceInfo(faces);
      if (!info) return;
      const s = dir === "normal-in" ? -1 : 1;
      v = [info.normal[0] * s, info.normal[1] * s, info.normal[2] * s];
    }
    const round = (x: number) => Math.round(x * 1e6) / 1e6;
    patchBc(id, { vector: [round(v[0] * magnitude), round(v[1] * magnitude), round(v[2] * magnitude)] } as Partial<BC>);
  }

  const [step, setStep] = useState<Step>("study");
  // A new condition or face pick always belongs to the conditions page.
  const steps: { value: Step; label: string; count?: number; alert?: boolean }[] = [
    { value: "study", label: "Study" },
    { value: "conditions", label: "Conditions", count: bcs.length },
    { value: "mesh", label: "Mesh" },
    { value: "criteria", label: "Criteria", count: draft.criteria.length },
    { value: "check", label: "Check", count: props.errors, alert: true },
  ];

  return (
    <div>
      <PageTabs idBase="study" label="Study setup" value={step} tabs={steps} onChange={setStep} />
      <div id="study-page" role="tabpanel" aria-labelledby={`study-tab-${step}`}>
      {step === "study" && <>
      <PanelSection title={draft.id ? "Edit study" : "New study"}>
        <div className="space-y-3">
          <div>
            <label className="text-[12.5px] text-studio-mute block mb-1" htmlFor="study-name">Name</label>
            <input id="study-name" className={studioInput} value={draft.name} maxLength={140} onChange={(e) => patch({ name: e.target.value })} />
          </div>
          <fieldset>
            <legend className="text-[12.5px] text-studio-mute mb-1">Study type</legend>
            {draft.id ? (
              <p className="text-[13px] text-studio-text">
                {STUDY_TYPE_LABELS[type].label} <span className="text-studio-mute">· {STUDY_TYPE_LABELS[type].physics}. The type of a saved study cannot change.</span>
              </p>
            ) : (
              <div role="radiogroup" aria-label="Study type" className="grid gap-1.5">
                {(["STATIC_STRUCTURAL", "THERMAL_STEADY", "MODAL"] as const).map((t) => {
                  const on = t === type;
                  return (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => props.setType(t)}
                      className={cn("text-left px-3.5 py-2 rounded-[14px] transition-colors", on ? "bg-studio-cyan text-studio-bg" : "bg-studio-text/[0.05] text-studio-text hover:bg-studio-text/10")}
                    >
                      <span className="block text-[13px] font-medium">{STUDY_TYPE_LABELS[t].label}</span>
                      <span className="block text-[12px] opacity-70">{STUDY_TYPE_LABELS[t].physics}</span>
                    </button>
                  );
                })}
                {PLANNED_STUDY_TYPES.map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={false} disabled aria-describedby="planned-note" className="text-left px-3.5 py-1.5 opacity-60 cursor-not-allowed">
                    <span className="block text-[13px] text-studio-mute">{STUDY_TYPE_LABELS[t].label}</span>
                    <span className="block text-[12px] text-studio-mute">Not available here</span>
                  </button>
                ))}
                <p id="planned-note" className="mt-2 text-[12px] text-studio-mute">
                  CFD and motion studies are delivered by our engineers with external tools, not run or shown here.
                </p>
              </div>
            )}
          </fieldset>
        </div>
      </PanelSection>

      <PanelSection title="Material">
        <select aria-label="Material" className={studioInput} value={draft.materialId ?? ""} onChange={(e) => patch({ materialId: e.target.value || null })}>
          <option value="">— select material —</option>
          {props.materials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
              {type === "THERMAL_STEADY" && m.thermalConductivity == null ? " (no k)" : ""}
            </option>
          ))}
        </select>
        {material && (
          <div className="mt-2 font-mono text-[12px] text-studio-mute space-y-0.5">
            {type === "THERMAL_STEADY" ? (
              <p className={material.thermalConductivity == null ? "text-warn" : undefined}>
                k {material.thermalConductivity != null ? `${fmtNum(material.thermalConductivity)} W/m·K` : "— not defined for this material"} (constant, isotropic)
              </p>
            ) : (
              <p>E {fmtNum(material.youngsModulusMpa)} MPa · ν {material.poissonRatio} · ρ {fmtNum(material.densityKgM3)} kg/m³</p>
            )}
            {type === "STATIC_STRUCTURAL" && (
              <p>σy {material.yieldStrengthMpa != null ? `${fmtNum(material.yieldStrengthMpa)} MPa` : "—"} · σu {material.ultimateStrengthMpa != null ? `${fmtNum(material.ultimateStrengthMpa)} MPa` : "—"}</p>
            )}
            <p className="font-sans">Source: {material.source}. Handbook values, not certified.</p>
          </div>
        )}
      </PanelSection>

      <PanelSection title="Assumptions">
        <textarea aria-label="Assumptions" rows={3} maxLength={4000} className={cn(studioInput, "h-auto max-md:h-auto py-2")} value={draft.assumptions} onChange={(e) => patch({ assumptions: e.target.value })} />
      </PanelSection>
      </>}

      {step === "conditions" && <PanelSection title={type === "THERMAL_STEADY" ? "Thermal boundary conditions" : type === "MODAL" ? "Constraints" : "Constraints and loads"}>
        {!props.hasFaceIds && <Explain tone="warn" className="mb-3">This viewer file has no B-rep face ids, so faces cannot be picked.</Explain>}
        <More summary={type === "THERMAL_STEADY" ? "Other faces are insulated" : type === "MODAL" ? "No constraint means free-free" : "Source frame, Z up"} className="mb-2">
          <p>Press <Crosshair className="inline size-3.5" aria-label="pick" /> on a condition, then click faces. Shift and click adds or removes one.</p>
          <p>
            {type === "THERMAL_STEADY"
              ? "At least one fixed temperature or convection face is required."
              : type === "MODAL"
                ? "Free-free gives six rigid-body modes near 0 Hz, reported and excluded. Displacement constraints hold components at zero; empty is free."
                : "Vectors are in the source frame."}{" "}
            {units}
          </p>
        </More>
        <ul className={cn(bcs.length > 0 && "border-t border-studio-line")}>
          {bcs.map((bc) => {
            const active = props.activeBc === bc.id;
            const color = props.colorOf(bc.id);
            const withFaces = hasFacesBc(bc);
            return (
              <li key={bc.id} className={cn("border-b border-studio-line py-3.5 space-y-2.5", active && "-mx-3 px-3 rounded-[14px] bg-studio-cyan/[0.12]")}>
                <div className="flex items-center gap-2">
                  <span className="size-3.5 shrink-0" style={{ background: color }} aria-hidden />
                  <input aria-label={`Condition label (${bc.type.replace(/_/g, " ").toLowerCase()})`} className={studioInput} value={bc.label ?? ""} maxLength={80} onChange={(e) => patchBc(bc.id, { label: e.target.value })} />
                  
                  {withFaces && (
                    <button
                      type="button"
                      aria-label={active ? "Stop picking faces" : "Pick faces for this condition"}
                      aria-pressed={active && props.picking}
                      onClick={() => props.setActiveBc(active ? null : bc.id)}
                      disabled={!props.hasFaceIds}
                      className={cn("size-9 max-md:size-11 grid place-items-center rounded-full shrink-0 disabled:opacity-30 border", active ? "bg-studio-cyan text-studio-bg border-transparent" : "text-studio-text hover:border-studio-cyan border-studio-metal/50")}
                    >
                      <Crosshair className="size-3.5" aria-hidden />
                    </button>
                  )}
                  <button type="button" aria-label="Remove condition" onClick={() => props.removeBc(bc.id)} className="size-9 max-md:size-11 -mr-2 grid place-items-center text-studio-mute hover:text-bad shrink-0">
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </div>
                {withFaces && (
                  <p className="text-[12px] text-studio-mute">
                    {BC_KINDS[type].find(([k]) => k === bc.type)?.[1]} · {bc.faces.length === 0 ? <span className="text-warn">no faces</span> : <>faces <span className="font-mono text-studio-text">{bc.faces.join(", ")}</span></>}
                    {bc.faces.length > 0 && (
                      <button type="button" className="ml-2 text-studio-mute hover:text-studio-text underline" onClick={() => patchBc(bc.id, { faces: [] } as Partial<BC>)}>
                        clear
                      </button>
                    )}
                  </p>
                )}
                {bc.type === "DISPLACEMENT" && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["ux", "uy", "uz"] as const).map((k) => (
                      <label key={k} className="text-[12px] text-studio-mute">
                        {k} mm
                        <NumInput label={`${k} (mm, empty = free)`} value={bc[k]} allowNull onChange={(v) => patchBc(bc.id, { [k]: v } as Partial<BC>)} />
                      </label>
                    ))}
                  </div>
                )}
                {(bc.type === "FORCE" || bc.type === "GRAVITY") && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0, 1, 2].map((i) => (
                      <label key={i} className="text-[12px] text-studio-mute">
                        {bc.type === "FORCE" ? `F${"xyz"[i]} N` : `g${"xyz"[i]} m/s²`}
                        <NumInput
                          label={bc.type === "FORCE" ? `Force ${"XYZ"[i]} component (N)` : `Acceleration ${"XYZ"[i]} (m/s²)`}
                          value={bc.vector[i]}
                          onChange={(v) => {
                            const vec = [...bc.vector] as Vec3;
                            vec[i] = v ?? 0;
                            patchBc(bc.id, { vector: vec } as Partial<BC>);
                          }}
                        />
                      </label>
                    ))}
                  </div>
                )}
                {bc.type === "FORCE" && <ForceHelper magnitude={Math.hypot(...bc.vector)} canNormal={bc.faces.length > 0} onApply={(mag, dir) => setForceDirection(bc.id, bc.faces, mag, dir)} />}
                {bc.type === "PRESSURE" && (
                  <label className="block text-[12px] text-studio-mute">
                    Pressure MPa (positive acts along the inward normal)
                    <NumInput label="Pressure (MPa)" value={bc.magnitudeMpa} onChange={(v) => patchBc(bc.id, { magnitudeMpa: v ?? 0 } as Partial<BC>)} />
                  </label>
                )}
                {bc.type === "TEMPERATURE" && (
                  <label className="block text-[12px] text-studio-mute">
                    Temperature °C
                    <NumInput label="Temperature (°C)" value={bc.temperatureC} onChange={(v) => patchBc(bc.id, { temperatureC: v ?? 0 } as Partial<BC>)} />
                  </label>
                )}
                {bc.type === "HEAT_FLUX" && (
                  <label className="block text-[12px] text-studio-mute">
                    Heat flux W/m² (positive = into the body)
                    <NumInput label="Heat flux (W/m², positive into the body)" value={bc.fluxWm2} onChange={(v) => patchBc(bc.id, { fluxWm2: v ?? 0 } as Partial<BC>)} />
                  </label>
                )}
                {bc.type === "CONVECTION" && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="text-[12px] text-studio-mute">
                      h W/m²·K
                      <NumInput label="Film coefficient h (W/m²·K)" value={bc.hWm2K} onChange={(v) => patchBc(bc.id, { hWm2K: v ?? 0 } as Partial<BC>)} />
                    </label>
                    <label className="text-[12px] text-studio-mute">
                      Ambient T∞ °C
                      <NumInput label="Ambient temperature (°C)" value={bc.ambientC} onChange={(v) => patchBc(bc.id, { ambientC: v ?? 0 } as Partial<BC>)} />
                    </label>
                    <p className="col-span-2 text-[12px] text-studio-mute">Typical h: still air 5–10, forced air 25–250 W/m²·K. Not computed from flow.</p>
                  </div>
                )}
                {bc.type === "VOLUMETRIC_HEAT" && (
                  <label className="block text-[12px] text-studio-mute">
                    Heat generation W/m³ (whole solid)
                    <NumInput label="Volumetric heat generation (W/m³)" value={bc.qWm3} onChange={(v) => patchBc(bc.id, { qWm3: v ?? 0 } as Partial<BC>)} />
                  </label>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {BC_KINDS[type].map(([k, l]) => (
            <button key={k} type="button" onClick={() => props.addBc(k)} className={btn}>
              <Plus className="size-3" aria-hidden /> {l}
            </button>
          ))}
        </div>
      </PanelSection>}

      {step === "mesh" && "modeCount" in cfg && (
        <PanelSection title="Modes">
          <div className="grid grid-cols-2 gap-2 items-end">
            <label className="text-[12px] text-studio-mute">
              Number of modes (1–{MAX_MODES})
              <NumInput label="Number of modes" value={cfg.modeCount} onChange={(v) => v != null && patch({ config: { ...cfg, modeCount: Math.max(1, Math.min(MAX_MODES, Math.round(v))) } })} />
            </label>
            <label className="text-[12px] text-studio-mute">
              Frequency shift Hz (optional)
              <NumInput label="Frequency shift (Hz, empty = lowest modes)" value={cfg.frequencyShiftHz} allowNull placeholder="none" onChange={(v) => patch({ config: { ...cfg, frequencyShiftHz: v != null && v > 0 ? v : null } })} />
            </label>
          </div>
          <More summary="Frequency shift"><p>Without a shift the lowest modes are computed. With a shift, the modes nearest that frequency are returned instead (the first natural frequency is then not evaluated).</p></More>
        </PanelSection>
      )}

      {step === "mesh" && <PanelSection title="Mesh">
        <div className="space-y-3">
          <label className="text-[12px] text-studio-mute">
            Element size mm (empty = auto)
            <NumInput
              label="Element size (mm)"
              value={cfg.mesh.sizeMm}
              allowNull
              placeholder="auto"
              onChange={(v) => patch({ config: { ...cfg, mesh: { ...cfg.mesh, sizeMm: v != null && v > 0 ? v : null } } as AnyDraftConfig })}
            />
          </label>
          <Segmented<"1" | "2">
            label="Element order"
            value={String(cfg.mesh.order) as "1" | "2"}
            onChange={(v) => patch({ config: { ...cfg, mesh: { ...cfg.mesh, order: v === "1" ? 1 : 2 } } as AnyDraftConfig })}
            options={[
              { value: "1", label: "Linear tet4", title: "Order 1" },
              { value: "2", label: "Quadratic tet10", title: type === "STATIC_STRUCTURAL" ? "Order 2 (recommended for stress)" : "Order 2 (recommended)" },
            ]}
          />
        </div>
      </PanelSection>}

      {step === "criteria" && <PanelSection title="Acceptance criteria">
        {draft.criteria.length === 0 && <p className={cn(note, "mb-3")}>Without criteria, results are not judged as passed or failed.</p>}
        <ul className="space-y-3">
          {draft.criteria.map((c, i) => {
            const set = (p: Partial<Criterion>) => patch({ criteria: draft.criteria.map((x, k) => (k === i ? { ...x, ...p } : x)) });
            const options = metrics.includes(c.metric) ? metrics : [...metrics, c.metric];
            return (
              <li key={i} className="grid grid-cols-[4rem_1fr_2.25rem] gap-1.5 items-center border-b border-studio-line pb-3">
                <select aria-label="Metric" className={cn(studioInput, "col-span-3")} value={c.metric} onChange={(e) => set({ metric: e.target.value as MetricKey, unit: METRIC_LABELS[e.target.value as MetricKey].unit })}>
                  {options.map((k) => (
                    <option key={k} value={k}>{METRIC_LABELS[k].label} ({METRIC_LABELS[k].unit})</option>
                  ))}
                </select>
                <select aria-label="Comparator" className={cn(studioInput, "w-16")} value={c.comparator} onChange={(e) => set({ comparator: e.target.value as Criterion["comparator"] })}>
                  {["<=", "<", ">=", ">"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <NumInput label={`Threshold (${METRIC_LABELS[c.metric].unit})`} value={c.threshold} onChange={(v) => set({ threshold: v ?? 0 })} />
                <button type="button" aria-label="Remove criterion" onClick={() => patch({ criteria: draft.criteria.filter((_, k) => k !== i) })} className="text-studio-mute hover:text-bad p-1">
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
                {props.requirements.length > 0 && (
                  <select
                    aria-label="Linked requirement"
                    className={cn(studioInput, "col-span-3")}
                    value={c.requirementId ?? ""}
                    onChange={(e) => {
                      const r = props.requirements.find((x) => x.id === e.target.value);
                      const linked: Partial<Criterion> = { requirementId: e.target.value || null };
                      if (r?.metric && (metrics as string[]).includes(r.metric) && r.threshold != null && r.comparator && ["<=", "<", ">=", ">"].includes(r.comparator)) {
                        linked.metric = r.metric as MetricKey;
                        linked.threshold = r.threshold;
                        linked.comparator = r.comparator as Criterion["comparator"];
                        linked.unit = METRIC_LABELS[r.metric as MetricKey].unit;
                      }
                      set(linked);
                    }}
                  >
                    <option value="">No linked requirement</option>
                    {props.requirements.map((r) => (
                      <option key={r.id} value={r.id}>{r.code} · {r.title}</option>
                    ))}
                  </select>
                )}
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => patch({ criteria: [...draft.criteria, { ...DEFAULT_CRITERION[type] }] })}
          className={cn(btn, "mt-3")}
        >
          <Plus className="size-3" aria-hidden /> Criterion
        </button>
      </PanelSection>}

      {step === "check" && <PanelSection title={props.serverChecked ? "Server validation" : "Setup check"} aside={props.errors ? `${props.errors} error${props.errors === 1 ? "" : "s"}` : "no errors"}>
        {props.issues.length === 0 ? (
          <p className="text-[12.5px] text-ok">Ready to submit.</p>
        ) : (
          <ul className="space-y-2" aria-live="polite">
            {props.issues.map((i, k) => (
              <li key={k} className={cn("text-[13px] pl-3 border-l-2 py-0.5", i.level === "error" ? "border-bad text-studio-text" : "border-warn text-studio-mute")}>
                <span className={i.level === "error" ? "text-bad" : "text-warn"}>{i.level === "error" ? "Error" : "Warning"}:</span> {i.message}
              </li>
            ))}
          </ul>
        )}
        <More summary="Inputs lock on submit"><p>The server repeats these checks on submit, then freezes the inputs (revision, source file hash, material, configuration, criteria) into an immutable snapshot.</p></More>
      </PanelSection>}
      </div>

      <div className="px-5 py-4 space-y-2.5 sticky bottom-0 z-10 bg-studio-panel/95 border-t border-studio-line">
        {props.message && (
          <p role="status" className={cn("text-[12.5px]", props.message.tone === "ok" ? "text-ok" : "text-bad")}>
            {props.message.text}
          </p>
        )}
        {props.errors > 0 && step !== "check" && (
          <button type="button" onClick={() => setStep("check")} className="block text-left text-[12.5px] text-studio-text underline underline-offset-[3px] decoration-bad">
            {props.errors} item{props.errors === 1 ? "" : "s"} to complete before this study can run
          </button>
        )}
        <div className="flex gap-2">
          <button type="button" onClick={props.onSubmit} disabled={!!props.saving || props.errors > 0 || draft.name.trim().length < 2} className={cn(btnPrimary, "flex-1")}>
            {props.saving === "submit" ? "Submitting…" : "Save and run"}
          </button>
          <button type="button" onClick={props.onSave} disabled={!!props.saving || draft.name.trim().length < 2} className={btn}>
            {props.saving === "save" ? "Saving…" : "Save draft"}
          </button>
          <button type="button" onClick={props.onCancel} className={cn(btn, "border-transparent px-2")}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function ForceHelper({ magnitude, canNormal, onApply }: { magnitude: number; canNormal: boolean; onApply: (mag: number, dir: string) => void }) {
  const [mag, setMag] = useState<number | null>(Math.round(magnitude * 1000) / 1000 || 100);
  const [dir, setDir] = useState("-Z");
  return (
    <div className="flex items-end gap-1.5">
      <label className="text-[12px] text-studio-mute flex-1">
        |F| N
        <NumInput label="Force magnitude (N)" value={mag} onChange={setMag} />
      </label>
      <label className="text-[12px] text-studio-mute flex-1">
        Direction
        <select aria-label="Force direction" className={studioInput} value={dir} onChange={(e) => setDir(e.target.value)}>
          {["+X", "-X", "+Y", "-Y", "+Z", "-Z"].map((d) => (
            <option key={d} value={d}>Along {d}</option>
          ))}
          <option value="normal-in" disabled={!canNormal}>Into face (−normal)</option>
          <option value="normal-out" disabled={!canNormal}>Out of face (+normal)</option>
        </select>
      </label>
      <button type="button" onClick={() => mag != null && onApply(mag, dir)} className={btn}>
        Apply
      </button>
    </div>
  );
}
