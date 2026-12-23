"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { GizmoHelper, GizmoViewcube } from "@react-three/drei";
import { CameraRig, type CameraRigHandle } from "./camera-rig";
import { loadViewerGlb, type GlbProgress, type LoadedModel } from "./glb";
import { Axes, Backdrop, Floor, LoadArrows, Lights, MeasureOverlay, SectionVisual } from "./helpers";
import { ModelScene, type GhostStyle } from "./model-scene";
import { ResultScene } from "./result-scene";
import type { Insets, LoadArrow, LoadedModelInfo, Measurement, PickedPoint, ProbeHit, ResultDisplay, StudioTheme, Tool, Vec3, ViewerApi, ViewSettings } from "./types";

export type ViewerLoadState = { status: "idle" | "loading" | "ready" | "error"; message?: string };

export type ViewerProps = {
  glbUrl: string | null;
  compareUrl: string | null;
  compareMode: "overlay" | "side";
  showModel: boolean;
  settings: ViewSettings;
  theme: StudioTheme;
  /** Pixels of the canvas covered by panels. */
  insets: Insets;
  /** Distance of the view cube from the canvas edges, or null to leave it out. */
  gizmo: { right: number; bottom: number } | null;
  hidden: ReadonlySet<string>;
  /** Part ids to mark as selected (one part, or every part of an assembly node). */
  selected: ReadonlySet<string>;
  tool: Tool;
  faceColors: Map<number, string> | null;
  loadArrows: LoadArrow[];
  measurements: Measurement[];
  pendingPoints: PickedPoint[];
  result: ResultDisplay | null;
  probe: ProbeHit | null;
  onProbe: (p: ProbeHit | null) => void;
  onSelectPart: (id: string | null) => void;
  onFacePick: (tag: number, additive: boolean) => void;
  onPick: (p: PickedPoint) => void;
  onModelInfo: (info: LoadedModelInfo | null) => void;
  onLoadState: (s: ViewerLoadState) => void;
  onCompareState: (s: ViewerLoadState) => void;
  onContextLost: () => void;
  /** Real download/parse progress of the main model GLB (high frequency; write to a store, not state). */
  onProgress?: (p: GlbProgress | null) => void;
  apiRef: React.MutableRefObject<ViewerApi | null>;
};

const DEFAULT_S2W = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
const COMPARE_GHOST: Record<StudioTheme, GhostStyle> = { dark: { color: "#ffffff", opacity: 0.24 }, light: { color: "#000000", opacity: 0.22 } };
const NONE: ReadonlySet<string> = new Set();

/** Bounding box of visible meshes only (hidden parts and helpers excluded). */
function visibleBox(root: THREE.Object3D | null): THREE.Box3 {
  const box = new THREE.Box3();
  if (!root) return box;
  root.updateMatrixWorld(true);
  const tmp = new THREE.Box3();
  const walk = (o: THREE.Object3D) => {
    if (!o.visible) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry && !Array.isArray(m.material) && (m.material as THREE.Material).colorWrite !== false) {
      const g = m.geometry as THREE.BufferGeometry;
      if (!g.boundingBox) g.computeBoundingBox();
      if (g.boundingBox) box.union(tmp.copy(g.boundingBox).applyMatrix4(m.matrixWorld));
    }
    o.children.forEach(walk);
  };
  walk(root);
  return box;
}

/** A few thousand points spread over the visible meshes, enough to frame the silhouette closely. */
function samplePoints(root: THREE.Object3D | null): THREE.Vector3[] {
  const meshes: THREE.Mesh[] = [];
  root?.updateMatrixWorld(true);
  root?.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !Array.isArray(m.material) && m.material.colorWrite !== false && m.geometry.attributes.position) meshes.push(m);
  });
  const total = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
  const out: THREE.Vector3[] = [];
  for (const m of meshes) {
    const p = m.geometry.attributes.position;
    const n = Math.max(24, Math.round((4000 * p.count) / Math.max(total, 1)));
    const step = Math.max(1, Math.floor(p.count / n));
    for (let i = 0; i < p.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  }
  return out;
}

function useGlb(url: string | null, onState: (s: ViewerLoadState) => void, onProgress?: (p: GlbProgress | null) => void) {
  const [model, setModel] = useState<LoadedModel | null>(null);
  const onStateRef = useRef(onState);
  onStateRef.current = onState;
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  useEffect(() => {
    if (!url) {
      setModel(null);
      onStateRef.current({ status: "idle" });
      return;
    }
    const ctrl = new AbortController();
    let loaded: LoadedModel | null = null;
    onStateRef.current({ status: "loading" });
    onProgressRef.current?.(null);
    loadViewerGlb(url, ctrl.signal, (p) => !ctrl.signal.aborted && onProgressRef.current?.(p))
      .then((m) => {
        if (ctrl.signal.aborted) return m.dispose();
        loaded = m;
        setModel(m);
        onStateRef.current({ status: "ready" });
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setModel(null);
        onStateRef.current({ status: "error", message: e instanceof Error ? e.message : "Viewer file failed to load." });
      });
    return () => {
      ctrl.abort();
      setModel(null);
      loaded?.dispose();
    };
  }, [url]);
  return model;
}

function Scene(props: ViewerProps) {
  const { settings, result, showModel } = props;
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const rig = useRef<CameraRigHandle | null>(null);
  const camera = useThree((s) => s.camera);
  const cameraRef = useRef<THREE.Camera | null>(null);
  cameraRef.current = camera;
  const content = useRef<THREE.Group>(null);
  const hoverRef = useRef<((ids: string[] | null) => void) | null>(null);
  const model = useGlb(props.glbUrl, props.onLoadState, props.onProgress);
  const compare = useGlb(props.compareUrl, props.onCompareState);
  const srcToWorld = model?.srcToWorld ?? DEFAULT_S2W;

  useEffect(() => {
    props.onModelInfo(model?.info ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  useEffect(() => {
    gl.localClippingEnabled = true;
    const canvas = gl.domElement;
    const lost = (e: Event) => {
      e.preventDefault();
      props.onContextLost();
    };
    canvas.addEventListener("webglcontextlost", lost);
    return () => canvas.removeEventListener("webglcontextlost", lost);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl]);

  // Reference box: unexploded model, or the result surface in results mode.
  const resultBox = useMemo(() => {
    if (!result) return null;
    const b = new THREE.Box3();
    const p = result.field.positions;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.length; i += 3) b.expandByPoint(v.set(p[i], p[i + 1], p[i + 2]));
    return b.applyMatrix4(srcToWorld);
  }, [result?.field, srcToWorld]); // eslint-disable-line react-hooks/exhaustive-deps
  const refBox = useMemo(() => {
    if (showModel && model) return model.worldBox.clone();
    if (resultBox) return resultBox.clone();
    if (model) return model.worldBox.clone();
    return new THREE.Box3(new THREE.Vector3(-50, -50, -50), new THREE.Vector3(50, 50, 50));
  }, [showModel, model, resultBox]);
  const scaleRef = refBox.getSize(new THREE.Vector3()).length();

  // Side-by-side offset for revision comparison.
  const compareOffset = useMemo<Vec3 | null>(() => {
    if (!model || !compare || props.compareMode !== "side") return null;
    const w = model.worldBox.getSize(new THREE.Vector3()).x;
    const wc = compare.worldBox.getSize(new THREE.Vector3()).x;
    return [model.worldBox.max.x - compare.worldBox.min.x + 0.15 * Math.max(w, wc), 0, 0];
  }, [model, compare, props.compareMode]);

  // ── Section plane (stable instance, mutated in place) ──
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), []);
  const sourceBox = useMemo(() => {
    if (model && showModel) return model.sourceBox;
    if (resultBox) return resultBox.clone().applyMatrix4(srcToWorld.clone().invert());
    return model?.sourceBox ?? null;
  }, [model, showModel, resultBox, srcToWorld]);
  const sec = settings.section;
  useLayoutEffect(() => {
    if (!sourceBox) return;
    const ax = sec.axis === "x" ? 0 : sec.axis === "y" ? 1 : 2;
    const lo = sourceBox.min.getComponent(ax);
    const hi = sourceBox.max.getComponent(ax);
    const c = lo + (hi - lo) * sec.offset;
    const nSrc = new THREE.Vector3().setComponent(ax, sec.flip ? 1 : -1);
    const pSrc = sourceBox.getCenter(new THREE.Vector3()).setComponent(ax, c);
    plane.setFromNormalAndCoplanarPoint(nSrc.transformDirection(srcToWorld), pSrc.applyMatrix4(srcToWorld));
    invalidate();
  }, [plane, sourceBox, sec.axis, sec.offset, sec.flip, srcToWorld, invalidate]);
  const clipPlane = sec.enabled && sourceBox ? plane : null;

  // ── Camera: fit on first load ──
  const fittedFor = useRef<string | null>(null);
  useEffect(() => {
    const key = showModel ? model?.root.uuid : result ? `r:${result.field.header.jobId ?? ""}:${result.field.header.nodeCount}` : null;
    if (!key || fittedFor.current === key || !rig.current) return;
    fittedFor.current = key;
    rig.current.fitTo(refBox, rig.current.viewDirection("iso"), { animate: showModel, entrance: showModel, points: samplePoints(content.current) });
  }, [model, result, showModel, refBox]);

  // ── Imperative API for the shell ──
  useEffect(() => {
    props.apiRef.current = {
      fit() {
        const b = visibleBox(content.current);
        rig.current?.fitTo(b.isEmpty() ? refBox : b, undefined, { points: samplePoints(content.current) });
      },
      fitParts(ids) {
        const b = new THREE.Box3();
        for (const id of ids) {
          const p = model?.partById.get(id);
          if (p) b.union(new THREE.Box3().setFromObject(p.node));
        }
        if (!b.isEmpty()) rig.current?.fitTo(b);
      },
      hover(ids) {
        hoverRef.current?.(ids);
      },
      setView(v) {
        if (!rig.current) return;
        const b = visibleBox(content.current);
        rig.current.fitTo(b.isEmpty() ? refBox : b, rig.current.viewDirection(v), { points: samplePoints(content.current) });
      },
      reset() {
        rig.current?.fitTo(refBox, rig.current.viewDirection("iso"), { points: samplePoints(content.current) });
      },
      screenshot() {
        const cam = cameraRef.current;
        if (!cam) return null;
        // Render synchronously and read back in the same task (no preserveDrawingBuffer needed).
        gl.render(scene, cam);
        try {
          return gl.domElement.toDataURL("image/png");
        } catch {
          return null;
        }
      },
      getCamera() {
        return rig.current?.getCamera() ?? { position: [0, 0, 0], target: [0, 0, 0], projection: "perspective", zoom: 1 };
      },
      setCamera(c) {
        rig.current?.setCamera(c);
      },
      faceInfo(tags) {
        return model?.faceInfo(tags) ?? null;
      },
    };
  });

  const arrowLength = scaleRef * 0.14;

  return (
    <>
      <Backdrop theme={props.theme} />
      <CameraRig projection={settings.projection} insets={props.insets} handleRef={rig} />
      <Lights
        preset={settings.lighting}
        theme={props.theme}
        envIntensity={settings.envIntensity}
        shadows={settings.shadows}
        box={refBox}
        neutral={!showModel}
        enterKey={showModel ? (model?.root.uuid ?? null) : null}
      />
      {(model || result) && <Floor box={refBox} theme={props.theme} grid={settings.grid} shadows={settings.shadows && showModel} />}
      {settings.axes && <Axes box={refBox} srcToWorld={srcToWorld} />}
      <group ref={content}>
        {model && (
          <group visible={showModel}>
            <ModelScene
              model={model}
              settings={settings}
              hidden={props.hidden}
              selected={props.selected}
              theme={props.theme}
              hoverRef={hoverRef}
              tool={props.tool}
              interactive={showModel}
              faceColors={props.faceColors}
              clipPlane={clipPlane}
              onSelectPart={props.onSelectPart}
              onFacePick={props.onFacePick}
              onPick={props.onPick}
            />
          </group>
        )}
        {compare && showModel && (
          <ModelScene
            model={compare}
            settings={settings}
            hidden={NONE}
            selected={NONE}
            theme={props.theme}
            tool="select"
            interactive={false}
            faceColors={null}
            clipPlane={clipPlane}
            ghost={props.compareMode === "overlay" ? COMPARE_GHOST[props.theme] : null}
            offset={compareOffset}
          />
        )}
        {result && !showModel && (
          <ResultScene display={result} srcToWorld={srcToWorld} clipPlane={clipPlane} probe={props.probe} onProbe={props.onProbe} interactive={props.tool === "probe" || props.tool === "select"} />
        )}
      </group>
      {clipPlane && <SectionVisual plane={plane} box={refBox} cap={settings.section.cap && (settings.renderMode === "solid" || settings.renderMode === "edges") && showModel} theme={props.theme} />}
      <MeasureOverlay measurements={props.measurements} pending={props.pendingPoints} scale={scaleRef} theme={props.theme} />
      {showModel && props.loadArrows.length > 0 && <LoadArrows arrows={props.loadArrows} srcToWorld={srcToWorld} length={arrowLength} />}
      {props.gizmo && <GizmoHelper alignment="bottom-right" margin={[props.gizmo.right, props.gizmo.bottom]} onUpdate={invalidate}>
        <GizmoViewcube
          color={props.theme === "dark" ? "#1a2733" : "#ffffff"}
          textColor={props.theme === "dark" ? "#e9f0f5" : "#0b1218"}
          strokeColor={props.theme === "dark" ? "#55707f" : "#9fb2c0"}
          hoverColor={props.theme === "dark" ? "#2f7aa8" : "#a9d3ee"}
          font="500 24px 'Inter Tight', Inter, Helvetica, Arial, sans-serif"
          opacity={1}
        />
      </GizmoHelper>}
    </>
  );
}

export default function Viewer(props: ViewerProps) {
  const onMissed = useCallback(
    (e: MouseEvent) => {
      if (e.type !== "click") return;
      if (props.tool === "select") props.onSelectPart(null);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.tool, props.onSelectPart],
  );
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      shadows="percentage"
      gl={{ antialias: true, stencil: true, alpha: false, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }}
      onPointerMissed={onMissed}
      className="!absolute inset-0 touch-none"
      aria-label="3D model viewport"
      role="img"
    >
      <Scene {...props} />
    </Canvas>
  );
}
