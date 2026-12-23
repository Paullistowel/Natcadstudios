"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { fetchNcsr, ncsrAnalysis, type NcsrField } from "@/lib/ncsr";
import { allFaceTags } from "@/lib/models/types";
import { StatusBadge } from "@/components/ui/status";
import { useToast } from "@/components/app/ui/toast";
import { type Mode, type StudioData } from "./data";
import { btnSolid } from "./ui";
import { useStudioTheme } from "./theme";
import { createProgressStore, ViewportLoading } from "./viewport-loading";
import { buildTree, countParts, descendants, findItem, fullName, leaves } from "./tree";
import { VIEWS } from "./views";
import { useStudioLayout } from "./chrome/layout";
import { WorkflowDock, MODE_LABEL } from "./chrome/workflow-dock";
import { ToolDock } from "./chrome/tool-dock";
import { OptionRows } from "./chrome/option-rows";
import { TitlePlate } from "./chrome/title-plate";
import { UtilityDock } from "./chrome/utility-dock";
import { Pane } from "./chrome/pane";
import { ResultLegend, SelectionReadout } from "./chrome/overlays";
import { ShortcutHelp } from "./chrome/shortcut-help";
import { autoDeformScale, availableFields, fieldValues, modesOf, viewField } from "./viewer/fields";
import { DEFAULT_SETTINGS, type LoadArrow, type LoadedModelInfo, type Measurement, type PickedPoint, type ProbeHit, type SavedCamera, type Tool, type ViewerApi, type ViewSettings } from "./viewer/types";
import type { ViewerLoadState } from "./viewer/viewer";
import { StructurePanel } from "./panels/structure-panel";
import { DisplayPanel, ScenePanel } from "./panels/display-panel";
import { InfoPanel, MeasurePanel, SavedViewsPanel } from "./panels/inspect-panels";
import { DesignPanel, type CompareState } from "./panels/design-panel";
import { SimulatePanel, type SimOverlay } from "./panels/simulate-panel";
import { TestPanel, ValidatePanel } from "./panels/records-panel";
import { ResultsPanel, type ResultControls, type ResultsPage } from "./panels/results-panel";

const Viewer = dynamic(() => import("./viewer/viewer"), {
  ssr: false,
  loading: () => <ViewportMessage title="Starting viewer" />,
});

function ViewportMessage({ title, children, tone = "info" }: { title: string; children?: React.ReactNode; tone?: "info" | "bad" }) {
  return (
    <div className="absolute z-[6] top-1/2 -translate-y-1/2 left-[calc(var(--in-l)+24px)] right-[calc(var(--in-r)+24px)]" role={tone === "bad" ? "alert" : "status"}>
      <p className="max-w-xl mx-auto text-center text-[22px] font-medium leading-tight tracking-[-0.03em] text-studio-text">{title}</p>
      {children && <div className="mt-3 max-w-md mx-auto text-center text-[14px] text-studio-mute leading-relaxed">{children}</div>}
    </div>
  );
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

type Pages = { VIEW: "display" | "measure" | "views"; DESIGN: "geometry" | "revisions" | "scope"; RESULTS: ResultsPage | "scene" };

export function StudioShell({ data, partNumber = null }: { data: StudioData; /** Drawing number, when the model has one. */ partNumber?: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const { theme } = useStudioTheme();
  const { model, revisions } = data;
  const signedIn = !!data.user;

  // ── Results (SUCCEEDED jobs only) ──
  const resultJobs = useMemo(
    () =>
      data.studies
        .flatMap((s) => s.jobs.filter((j) => j.status === "SUCCEEDED" && j.result).map((job) => ({ job, study: s, revision: revisions.find((r) => r.id === s.revisionId)?.revision ?? 0 })))
        .sort((a, b) => (b.job.finishedAt ?? "").localeCompare(a.job.finishedAt ?? "")),
    [data.studies, revisions],
  );
  const [jobId, setJobId] = useState<string | null>(() =>
    data.initial.job && resultJobs.some((j) => j.job.id === data.initial.job) ? data.initial.job : (resultJobs[0]?.job.id ?? null),
  );

  // ── Revision ──
  const [revNum, setRevNum] = useState<number | null>(() => {
    if (data.initial.rev != null && revisions.some((r) => r.revision === data.initial.rev)) return data.initial.rev;
    // A results deep link opens on the revision the job was solved on.
    if (data.initial.job || data.initial.mode === "RESULTS") {
      const j = resultJobs.find((x) => x.job.id === jobId);
      if (j?.revision) return j.revision;
    }
    return (revisions.find((r) => r.status === "READY") ?? revisions[0])?.revision ?? null;
  });
  const revision = revisions.find((r) => r.revision === revNum) ?? null;

  // ── Mode ──
  const [mode, setModeState] = useState<Mode>(() => data.initial.mode ?? (data.initial.job ? "RESULTS" : "VIEW"));
  const modeAvailable = (m: Mode): boolean => {
    if (m === "SIMULATE") return signedIn && (data.perms.canEdit || data.studies.length > 0);
    if (m === "TEST" || m === "VALIDATE") return !!data.project;
    if (m === "RESULTS") return resultJobs.length > 0;
    return true;
  };
  /** Why a mode has nothing to show, in plain words. */
  const modeReason = (m: Mode): string | undefined => {
    if (modeAvailable(m)) return undefined;
    if (m === "SIMULATE") return signedIn ? "No studies you can run or view" : "Needs a commissioned project";
    if (m === "RESULTS") return "No completed simulation yet";
    return "Needs a commissioned project";
  };

  // ── Viewer state ──
  const apiRef = useRef<ViewerApi | null>(null);
  const facePickRef = useRef<((tag: number, additive: boolean) => void) | null>(null);
  const [settings, setSettings] = useState<ViewSettings>(DEFAULT_SETTINGS);
  const update = useCallback((p: Partial<ViewSettings>) => setSettings((s) => ({ ...s, ...p })), []);
  const [tool, setTool] = useState<Tool>("select");
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [info, setInfo] = useState<LoadedModelInfo | null>(null);
  const [loadState, setLoadState] = useState<ViewerLoadState>({ status: "idle" });
  const [compare, setCompare] = useState<CompareState>(null);
  const [compareLoad, setCompareLoad] = useState<ViewerLoadState>({ status: "idle" });
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [pending, setPending] = useState<PickedPoint[]>([]);
  // Pending points live in a ref so the measurement is committed exactly once (no side effects inside
  // state updaters, which React may invoke twice in development).
  const pendingRef = useRef<PickedPoint[]>([]);
  const clearPending = useCallback(() => {
    pendingRef.current = [];
    setPending([]);
  }, []);
  const [overlay, setOverlay] = useState<SimOverlay>({ faceColors: null, arrows: [] });
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [help, setHelp] = useState(false);
  const [exploding, setExploding] = useState(false);
  const [pages, setPages] = useState<Pages>({ VIEW: "display", DESIGN: "geometry", RESULTS: "contour" });
  const [structurePage, setStructurePage] = useState<"parts" | "record">("parts");
  // GLB progress lives outside React state: only the loading overlay subscribes to it.
  const [progress] = useState(createProgressStore);
  const onProgress = useCallback((p: Parameters<typeof progress.set>[0]) => progress.set(p), [progress]);

  useEffect(() => {
    setWebgl(webglAvailable());
  }, []);

  // ── Result field ──
  const [field, setField] = useState<NcsrField | null>(null);
  const [fieldState, setFieldState] = useState<{ status: "idle" | "loading" | "ready" | "error"; message?: string }>({ status: "idle" });
  const [controls, setControlsState] = useState<ResultControls>({ fieldKey: "von_mises", bands: null, scaleT: 1, ghost: true, modeIndex: 1, animate: true });
  const setControls = useCallback((p: Partial<ResultControls>) => setControlsState((c) => ({ ...c, ...p })), []);
  const [probe, setProbe] = useState<ProbeHit | null>(null);
  const selJob = resultJobs.find((j) => j.job.id === jobId) ?? null;
  const fieldJobId = mode === "RESULTS" && selJob?.job.result?.fieldFileId ? selJob.job.id : null;
  useEffect(() => {
    if (!fieldJobId) return;
    const ctrl = new AbortController();
    setField(null);
    setProbe(null);
    setFieldState({ status: "loading" });
    fetchNcsr(`/api/results/${fieldJobId}/field`, ctrl.signal)
      .then((f) => {
        setField(f);
        setFieldState({ status: "ready" });
        const modal = ncsrAnalysis(f.header) === "MODAL";
        setControlsState((c) => {
          const next = { ...c, modeIndex: modesOf(f)[0]?.index ?? 1, scaleT: modal ? 1 : c.scaleT };
          return availableFields(f).some((o) => o.key === c.fieldKey) ? next : { ...next, fieldKey: availableFields(f)[0]?.key ?? "von_mises" };
        });
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setFieldState({ status: "error", message: e instanceof Error ? e.message : "Result field failed to load." });
      });
    return () => ctrl.abort();
  }, [fieldJobId]);
  // MODAL: the selected mode's normalised shape is shown through the displacement channel.
  const shown = useMemo(() => (field ? viewField(field, controls.modeIndex) : null), [field, controls.modeIndex]);
  const shownType = shown ? ncsrAnalysis(shown.header) : null;
  const values = useMemo(() => (shown ? fieldValues(shown, controls.fieldKey) ?? fieldValues(shown, availableFields(shown)[0]?.key ?? "von_mises") : null), [shown, controls.fieldKey]);
  const autoScale = useMemo(() => (shown ? autoDeformScale(shown) : null), [shown]);
  const resultDisplay = useMemo(
    () =>
      shown && values && mode === "RESULTS"
        ? { field: shown, values, bands: controls.bands, scale: controls.scaleT * (autoScale?.auto ?? 0), ghost: controls.ghost, animate: shownType === "MODAL" && controls.animate }
        : null,
    [shown, shownType, values, mode, controls.bands, controls.scaleT, controls.ghost, controls.animate, autoScale],
  );
  const shownMode = shownType === "MODAL" ? (modesOf(shown).find((x) => x.index === controls.modeIndex) ?? modesOf(shown)[0] ?? null) : null;
  const showModel = mode !== "RESULTS" || !resultDisplay;

  // ── Panes ──
  const layout = useStudioLayout({ paneInitially: mode !== "VIEW", structureInitially: false });
  const { setPane, setStructure, paneOpen, structureOpen, isPhone } = layout;

  // ── Mode changes ──
  const setMode = useCallback(
    (m: Mode) => {
      setModeState(m);
      setTool((t) => (m === "RESULTS" ? "probe" : t === "probe" || t === "pick-faces" ? "select" : t));
      pendingRef.current = [];
      setPending([]);
      if (m !== "DESIGN") setCompare(null);
      setPane(m !== "VIEW");
      if (m === "RESULTS") setStructure(false);
    },
    [setPane, setStructure],
  );
  useEffect(() => {
    if (mode === "RESULTS") setTool("probe");
  }, [mode]);

  const selectJob = useCallback(
    (id: string) => {
      setJobId(id);
      const j = resultJobs.find((x) => x.job.id === id);
      if (j && j.revision) setRevNum(j.revision);
      setMode("RESULTS");
    },
    [resultJobs, setMode],
  );

  // ── URL sync (no server round trip) ──
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("mode", mode);
    if (revNum != null) url.searchParams.set("rev", String(revNum));
    else url.searchParams.delete("rev");
    if (mode === "RESULTS" && jobId) url.searchParams.set("job", jobId);
    else url.searchParams.delete("job");
    window.history.replaceState(window.history.state, "", url);
  }, [mode, revNum, jobId]);

  // ── Revision processing poll ──
  const pendingRevId = revision && (revision.status === "UPLOADED" || revision.status === "PROCESSING") ? revision.id : null;
  useEffect(() => {
    if (!pendingRevId) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const res = await fetch(`/api/revisions/${pendingRevId}`, { cache: "no-store" }).catch(() => null);
      const st = res?.ok ? (await res.json()).revision?.status : null;
      if (stop) return;
      if (st === "READY" || st === "FAILED") return router.refresh();
      timer = setTimeout(tick, 3000);
    };
    timer = setTimeout(tick, 3000);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [pendingRevId, router]);

  // Reset per-revision view state.
  useEffect(() => {
    setHidden(new Set());
    setSelected(null);
    setMeasurements([]);
    clearPending();
    setInfo(null);
  }, [revision?.id, clearPending]);

  const glbUrl = revision?.status === "READY" && revision.viewerFileId ? `/api/revisions/${revision.id}/viewer` : null;
  const compareUrl = mode === "DESIGN" && compare ? `/api/revisions/${compare.revisionId}/viewer` : null;
  const tree = useMemo(() => buildTree(revision?.partTree ?? [], info?.parts ?? null), [revision?.partTree, info]);
  const selectedItem = useMemo(() => (selected ? (findItem(tree, selected)?.item ?? null) : null), [tree, selected]);
  const selectedIds = useMemo<ReadonlySet<string>>(() => new Set(selectedItem ? descendants(selectedItem) : selected ? [selected] : []), [selectedItem, selected]);
  const allFaces = useMemo(() => {
    const fromTree = allFaceTags(revision?.partTree ?? []);
    return fromTree.length ? fromTree : [...new Set((info?.parts ?? []).flatMap((p) => p.faceTags))];
  }, [revision?.partTree, info]);

  // ── Actions ──
  const isolate = useCallback(() => {
    if (!selectedIds.size) return;
    setHidden(new Set(tree.flatMap(leaves).filter((id) => !selectedIds.has(id))));
  }, [selectedIds, tree]);
  const hideSelected = useCallback(() => {
    if (!selectedItem) return;
    setHidden((h) => new Set([...h, ...leaves(selectedItem)]));
    setSelected(null);
  }, [selectedItem]);
  const zoomSelected = useCallback(() => {
    if (selectedItem) apiRef.current?.fitParts(leaves(selectedItem));
  }, [selectedItem]);
  const toggleHidden = useCallback((ids: string[], hide: boolean) => {
    setHidden((h) => {
      const n = new Set(h);
      ids.forEach((id) => (hide ? n.add(id) : n.delete(id)));
      return n;
    });
  }, []);
  const partCount = info?.parts.length ?? countParts(tree);
  const toggleExplode = useCallback(() => {
    const on = !exploding;
    setExploding(on);
    update({ explode: on ? 0.45 : 0 });
    // Let the parts move first, then frame them.
    setTimeout(() => apiRef.current?.fit(), 60);
  }, [exploding, update]);

  const screenshot = useCallback(() => {
    const url = apiRef.current?.screenshot();
    if (!url) return toast.push({ tone: "bad", title: "Image not saved. The viewer is not ready." });
    const a = document.createElement("a");
    a.href = url;
    a.download = `${model.slug}-R${revNum ?? 0}-${mode.toLowerCase()}${mode === "RESULTS" && values ? `-${values.key}` : ""}.png`;
    a.click();
    toast.push({ tone: "ok", title: "Image saved", detail: a.download });
  }, [model.slug, revNum, mode, values, toast]);

  const onPick = useCallback(
    (p: PickedPoint) => {
      const need = tool === "measure-angle" ? 3 : 2;
      const pts = [...pendingRef.current, p];
      if (pts.length < need) {
        pendingRef.current = pts;
        setPending(pts);
        return;
      }
      clearPending();
      const id = Math.random().toString(36).slice(2, 9);
      if (need === 2) {
        const d: [number, number, number] = [pts[1].source[0] - pts[0].source[0], pts[1].source[1] - pts[0].source[1], pts[1].source[2] - pts[0].source[2]];
        setMeasurements((m) => [...m, { id, kind: "distance", points: [pts[0], pts[1]], value: Math.hypot(...d), delta: d }]);
      } else {
        const a = pts[0].source, b = pts[1].source, c = pts[2].source;
        const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
        const v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
        const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1);
        setMeasurements((m) => [...m, { id, kind: "angle", points: [pts[0], pts[1], pts[2]], value: (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI }]);
      }
    },
    [tool, clearPending],
  );
  useEffect(() => clearPending(), [tool, clearPending]);

  const onFacePick = useCallback((tag: number, additive: boolean) => facePickRef.current?.(tag, additive), []);
  const onOverlay = useCallback((o: SimOverlay) => setOverlay(o), []);
  const overlayActive = mode === "SIMULATE";
  const faceColors = overlayActive ? overlay.faceColors : null;
  const loadArrows: LoadArrow[] = overlayActive ? overlay.arrows : [];

  // ── Keyboard shortcuts ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === "Escape") {
        setHelp(false);
        setSelected(null);
        clearPending();
        setProbe(null);
        setTool(mode === "RESULTS" ? "probe" : "select");
        return;
      }
      if (k === "?") return setHelp((h) => !h);
      if (k === "f" || k === "F") return apiRef.current?.fit();
      const v = VIEWS.find((x) => x.n === k);
      if (v) return apiRef.current?.setView(v.key);
      if (k === "w" || k === "W") return setSettings((s) => ({ ...s, renderMode: s.renderMode === "wireframe" ? "solid" : "wireframe" }));
      if (k === "h" || k === "H") return hideSelected();
      if (k === "i" || k === "I") return isolate();
      if (k === "z" || k === "Z") return zoomSelected();
      if (k === "s" || k === "S") return setSettings((x) => ({ ...x, section: { ...x.section, enabled: !x.section.enabled } }));
      if (mode === "RESULTS") return;
      if (k === "m" || k === "M") return setTool((t) => (t === "measure-distance" ? "select" : "measure-distance"));
      if (k === "a" || k === "A") return setTool((t) => (t === "measure-angle" ? "select" : "measure-angle"));
      if ((k === "e" || k === "E") && partCount > 1) return toggleExplode();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hideSelected, isolate, zoomSelected, toggleExplode, partCount, mode, clearPending]);

  const applyCamera = useCallback(
    (c: SavedCamera) => {
      update({ projection: c.projection });
      // Allow the projection switch to settle before moving.
      requestAnimationFrame(() => apiRef.current?.setCamera(c));
    },
    [update],
  );

  const sourceExtent = revision?.bbox ? { min: revision.bbox.min, max: revision.bbox.max } : null;

  // ── Viewport content state ──
  let viewportOverlay: React.ReactNode = null;
  if (webgl === false)
    viewportOverlay = (
      <ViewportMessage title="WebGL is not available" tone="bad">
        This browser cannot run the 3D viewer. Studies, results and records still work.
      </ViewportMessage>
    );
  else if (contextLost)
    viewportOverlay = (
      <ViewportMessage title="The graphics context was lost" tone="bad">
        <button type="button" className={btnSolid} onClick={() => window.location.reload()}>Reload</button>
      </ViewportMessage>
    );
  else if (!revision) viewportOverlay = <ViewportMessage title="This model has no revisions yet" />;
  else if (revision.status === "UPLOADED" || revision.status === "PROCESSING")
    viewportOverlay = (
      <ViewportMessage title={`R${revision.revision} is ${revision.status === "UPLOADED" ? "waiting for the engine" : "being processed"}`}>
        <StatusBadge status={revision.status} />
        <p className="mt-2">Updates automatically.</p>
      </ViewportMessage>
    );
  else if (revision.status === "FAILED")
    viewportOverlay = (
      <ViewportMessage title={`Processing of R${revision.revision} failed`} tone="bad">
        {revision.processingLog && data.perms.isTeam ? <pre className="mt-2 max-h-56 overflow-auto text-left whitespace-pre-wrap font-mono text-[12px] rounded-[10px] bg-studio-panel p-3">{revision.processingLog}</pre> : <p>The source file could not be processed. The engineering team has the processing log.</p>}
      </ViewportMessage>
    );
  else if (!revision.viewerFileId) viewportOverlay = <ViewportMessage title="No viewer file for this revision" tone="bad">The engine did not produce a viewer GLB for R{revision.revision}.</ViewportMessage>;

  const viewerReady = webgl === true && !contextLost && revision?.status === "READY" && !!revision.viewerFileId;

  // The contour scale stands beside the task pane, so results are framed to the right of it.
  const legendWidth = !isPhone && mode === "RESULTS" && resultDisplay ? 190 : 0;
  const viewInsets = useMemo(() => ({ ...layout.insets, left: layout.insets.left + legendWidth }), [layout.insets, legendWidth]);

  // ── Task pane ──
  const measure = (
    <MeasurePanel tool={tool} setTool={setTool} measurements={measurements} pending={pending} onClear={() => setMeasurements([])} onRemove={(id) => setMeasurements((m) => m.filter((x) => x.id !== id))} snap={settings.snapToVertex} setSnap={(v) => update({ snapToVertex: v })} />
  );
  let tabs: { value: string; label: string; count?: number }[] = [];
  let page = "";
  let content: React.ReactNode;
  if (mode === "VIEW") {
    page = pages.VIEW;
    tabs = [{ value: "display", label: "Display" }, { value: "measure", label: "Measure", count: measurements.length }, { value: "views", label: "Saved views" }];
    content =
      page === "display" ? <DisplayPanel settings={settings} update={update} sourceExtent={sourceExtent} /> : page === "measure" ? measure : <SavedViewsPanel revisionId={revision?.id ?? null} signedIn={signedIn} apiRef={apiRef} onApply={applyCamera} />;
  } else if (mode === "DESIGN") {
    page = pages.DESIGN;
    tabs = [{ value: "geometry", label: "Geometry" }, { value: "revisions", label: "Revisions" }, { value: "scope", label: "Scope" }];
    content = <DesignPanel page={pages.DESIGN} revision={revision} revisions={revisions} compare={compare} setCompare={setCompare} compareLoad={compareLoad} onSelectPart={setSelected} />;
  } else if (mode === "SIMULATE")
    content = (
      <SimulatePanel
        revision={revision}
        studies={data.studies}
        materials={data.materials}
        requirements={data.requirements}
        worker={data.worker}
        canEdit={data.perms.canEdit}
        isTeam={data.perms.isTeam}
        signedIn={signedIn}
        hasFaceIds={info?.hasFaceIds ?? false}
        allFaces={allFaces}
        partCount={partCount}
        apiRef={apiRef}
        facePickRef={facePickRef}
        tool={tool}
        setTool={setTool}
        onOverlay={onOverlay}
        onRefresh={() => router.refresh()}
        onOpenResults={selectJob}
      />
    );
  else if (mode === "TEST") content = <TestPanel plans={data.testPlans} projectId={data.project?.id ?? null} isTeam={data.perms.isTeam} />;
  else if (mode === "VALIDATE") content = <ValidatePanel checks={data.checks} projectId={data.project?.id ?? null} isTeam={data.perms.isTeam} />;
  else {
    page = pages.RESULTS;
    if (resultJobs.length)
      tabs = [
        { value: "contour", label: "Contour" },
        { value: "values", label: "Values" },
        { value: "criteria", label: "Criteria" },
        { value: "inputs", label: "Inputs" },
        { value: "scene", label: "Scene" },
      ];
    content =
      page === "scene" && resultJobs.length ? (
        <ScenePanel settings={settings} update={update} sourceExtent={sourceExtent} />
      ) : (
        <ResultsPanel
          page={page === "scene" ? "contour" : (page as ResultsPage)}
          jobs={resultJobs}
          studies={data.studies}
          jobId={jobId}
          onSelectJob={selectJob}
          field={shown}
          fieldState={fieldState}
          values={values}
          controls={controls}
          setControls={setControls}
          autoScale={autoScale}
          probe={probe}
          requirements={data.requirements}
          projectMember={data.perms.projectMember}
          onScreenshot={screenshot}
        />
      );
  }

  return (
    <div className="relative h-dvh overflow-hidden" style={layout.vars}>
      <main id="main" className="absolute inset-0 bg-studio-bg" aria-label="3D viewport" data-viewer-state={loadState.status}>
        {viewerReady && (
          <Viewer
            theme={theme}
            insets={viewInsets}
            gizmo={layout.gizmo}
            glbUrl={glbUrl}
            compareUrl={compareUrl}
            compareMode={compare?.mode ?? "overlay"}
            showModel={showModel}
            settings={settings}
            hidden={hidden}
            selected={selectedIds}
            tool={tool}
            faceColors={faceColors}
            loadArrows={loadArrows}
            measurements={measurements}
            pendingPoints={pending}
            result={resultDisplay}
            probe={probe}
            onProbe={setProbe}
            onSelectPart={setSelected}
            onFacePick={onFacePick}
            onPick={onPick}
            onModelInfo={setInfo}
            onLoadState={setLoadState}
            onCompareState={setCompareLoad}
            onContextLost={() => setContextLost(true)}
            onProgress={onProgress}
            apiRef={apiRef}
          />
        )}
        {webgl === null && <ViewportMessage title="Preparing" />}
        {viewportOverlay}
        {viewerReady && <ViewportLoading store={progress} state={loadState.status} />}
        {viewerReady && loadState.status === "error" && <ViewportMessage title="The model could not be displayed" tone="bad">{loadState.message}</ViewportMessage>}

        {viewerReady && mode === "RESULTS" && (
          <div className={cn("absolute z-[7] pointer-events-none max-md:left-3 max-md:top-[84px] md:left-[calc(var(--in-l)+16px)] md:top-1/2 md:-translate-y-1/2 transition-[left] duration-200", isPhone && paneOpen && layout.sheet > 0.5 && "hidden")}>
            {resultDisplay && shownType ? <ResultLegend display={resultDisplay} type={shownType} mode={shownMode} /> : fieldState.status === "loading" && <p className="text-[13px] text-studio-mute" role="status">Loading field</p>}
          </div>
        )}
      </main>

      <TitlePlate
        name={model.name}
        number={partNumber}
        project={data.project?.code ?? null}
        demo={model.ownership === "SYNTHETIC_DEMO"}
        revisions={revisions}
        revNum={revNum}
        onRevision={setRevNum}
      />
      <UtilityDock structureOpen={structureOpen} onStructure={() => setStructure(!structureOpen)} onScreenshot={screenshot} canCapture={viewerReady && loadState.status === "ready"} onHelp={() => setHelp(true)} signedIn={signedIn} slug={model.slug} />
      <WorkflowDock mode={mode} paneOpen={paneOpen} onMode={(m) => (m === mode ? setPane(!paneOpen) : setMode(m))} reason={modeReason} />

      <Pane
        side="left"
        open={paneOpen}
        layout={layout}
        title={MODE_LABEL[mode]}
        onClose={() => setPane(false)}
        idBase="task"
        tabs={tabs}
        page={page}
        onPage={(p) => setPages((x) => ({ ...x, [mode]: p }) as Pages)}
      >
        {content}
      </Pane>

      <Pane
        side="right"
        open={structureOpen}
        layout={layout}
        title="Structure"
        onClose={() => setStructure(false)}
        idBase="structure"
        tabs={showModel ? [{ value: "parts", label: "Parts", count: partCount }, { value: "record", label: "Record" }] : []}
        page={showModel ? structurePage : "record"}
        onPage={(p) => setStructurePage(p as "parts" | "record")}
        fill={showModel && structurePage === "parts"}
      >
        {showModel && structurePage === "parts" ? (
          <StructurePanel
            items={tree}
            hidden={hidden}
            selected={selected}
            onSelect={setSelected}
            onToggleHidden={toggleHidden}
            onShowAll={() => setHidden(new Set())}
            onHover={(ids) => apiRef.current?.hover(ids)}
            onZoom={(ids) => apiRef.current?.fitParts(ids)}
          />
        ) : (
          <InfoPanel model={model} revision={revision} info={info} />
        )}
      </Pane>

      <ToolDock
        mode={mode}
        enabled={viewerReady && loadState.status === "ready"}
        tool={tool}
        setTool={setTool}
        settings={settings}
        update={update}
        exploding={exploding}
        onExplode={toggleExplode}
        canExplode={partCount > 1}
        onFit={() => apiRef.current?.fit()}
        onReset={() => apiRef.current?.reset()}
        onView={(v) => apiRef.current?.setView(v)}
        hidden={isPhone && (paneOpen || structureOpen)}
        options={
          viewerReady && (
            <>
              {selectedItem && showModel && tool === "select" && (
                <SelectionReadout name={fullName(selectedItem)} number={selectedItem.number} count={selectedItem.children.length ? leaves(selectedItem).length : null} onZoom={zoomSelected} onIsolate={isolate} onHide={hideSelected} onClear={() => setSelected(null)} />
              )}
              <OptionRows
                tool={tool}
                setTool={setTool}
                resultsMode={mode === "RESULTS"}
                pending={pending.length}
                measurements={measurements}
                onClearMeasurements={() => setMeasurements([])}
                settings={settings}
                update={update}
                exploding={exploding && mode !== "RESULTS"}
                onExplodeClose={toggleExplode}
                onExplodeSettled={() => apiRef.current?.fit()}
                sourceExtent={sourceExtent}
                capAvailable={mode !== "RESULTS" && (settings.renderMode === "solid" || settings.renderMode === "edges")}
              />
            </>
          )
        }
      />
      <ShortcutHelp open={help} onClose={() => setHelp(false)} />
    </div>
  );
}
