"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { Bvh } from "@react-three/drei";
import { MAPS, worldToSource, type LoadedModel, type MeshRuntime } from "./glb";
import { HOVER_LAYER, SELECT_LAYER, SelectionOverlay, type SelectionHandle } from "./selection";
import { MATERIAL_PRESETS, type PickedPoint, type StudioTheme, type Tool, type Vec3, type ViewSettings } from "./types";

/** Hovered B-rep face: black on light parts, white on dark ones, so it reads on any material. */
const FACE_ON_LIGHT = new THREE.Color("#050505");
const FACE_ON_DARK = new THREE.Color("#ffffff");
const faceHoverColor = (c: THREE.Color) => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.18 ? FACE_ON_LIGHT : FACE_ON_DARK);
const EDGE_COLOR = new THREE.Color("#000000");

export type GhostStyle = { color: string; opacity: number };

type Props = {
  model: LoadedModel;
  settings: ViewSettings;
  hidden: ReadonlySet<string>;
  selected: ReadonlySet<string>;
  theme: StudioTheme;
  /** Lets the assembly tree highlight parts without a React render. */
  hoverRef?: React.MutableRefObject<((ids: string[] | null) => void) | null>;
  tool: Tool;
  interactive: boolean;
  /** B-rep face tag → highlight colour (SIMULATE mode). */
  faceColors: Map<number, string> | null;
  clipPlane: THREE.Plane | null;
  ghost?: GhostStyle | null;
  offset?: Vec3 | null;
  onSelectPart?: (id: string | null) => void;
  onFacePick?: (tag: number, additive: boolean) => void;
  onPick?: (p: PickedPoint) => void;
};

function isShown(o: THREE.Object3D | null): boolean {
  while (o) {
    if (!o.visible) return false;
    o = o.parent;
  }
  return true;
}

function makeStencilGroup(geometry: THREE.BufferGeometry, plane: THREE.Plane) {
  // Classic stencil capping (three.js webgl_clipping_stencil): back faces increment, front faces
  // decrement; inside a closed solid's cut the count is non-zero and the cap plane is drawn there.
  const group = new THREE.Group();
  const base = new THREE.MeshBasicMaterial({ depthWrite: false, depthTest: false, colorWrite: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc });
  const back = base.clone();
  back.side = THREE.BackSide;
  back.clippingPlanes = [plane];
  back.stencilFail = back.stencilZFail = back.stencilZPass = THREE.IncrementWrapStencilOp;
  const front = base.clone();
  front.side = THREE.FrontSide;
  front.clippingPlanes = [plane];
  front.stencilFail = front.stencilZFail = front.stencilZPass = THREE.DecrementWrapStencilOp;
  base.dispose();
  const m0 = new THREE.Mesh(geometry, back);
  const m1 = new THREE.Mesh(geometry, front);
  m0.renderOrder = m1.renderOrder = 1;
  m0.raycast = m1.raycast = () => undefined;
  group.add(m0, m1);
  return group;
}

export function ModelScene({ model, settings, hidden, selected, theme, hoverRef, tool, interactive, faceColors, clipPlane, ghost, offset, onSelectPart, onFacePick, onPick }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const hoverPart = useRef<string | null>(null);
  const hoverList = useRef<ReadonlySet<string> | null>(null);
  const overlay = useRef<SelectionHandle | null>(null);
  const hoverFace = useRef<{ tag: number } | null>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const faceColorsRef = useRef(faceColors);
  faceColorsRef.current = faceColors;

  const preset = MATERIAL_PRESETS[settings.materialPreset];
  const baseColor = useMemo(() => new THREE.Color(ghost?.color ?? settings.color ?? preset.color), [ghost?.color, settings.color, preset.color]);

  /** Files that bring their own materials show them until a preset or a colour is chosen. */
  const asSupplied = settings.materialPreset === "source" && !settings.color && !ghost;

  // ── Vertex colours: base + per-face BC colours + hovered face (B-rep sources only) ──
  const paint = useCallback(() => {
    const fc = faceColorsRef.current;
    const tmp = new THREE.Color();
    for (const rt of model.meshes) {
      if (!rt.colors) continue;
      const arr = rt.colors.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = baseColor.r;
        arr[i + 1] = baseColor.g;
        arr[i + 2] = baseColor.b;
      }
      if (rt.faceVerts && fc) {
        for (const [tag, hex] of fc) {
          const verts = rt.faceVerts.get(tag);
          if (!verts) continue;
          tmp.set(hex);
          for (const v of verts) {
            arr[3 * v] = tmp.r;
            arr[3 * v + 1] = tmp.g;
            arr[3 * v + 2] = tmp.b;
          }
        }
      }
      const hf = hoverFace.current;
      if (hf && rt.faceVerts) {
        const verts = rt.faceVerts.get(hf.tag);
        const hc = faceHoverColor(baseColor);
        if (verts) for (const v of verts) {
          arr[3 * v] = hc.r;
          arr[3 * v + 1] = hc.g;
          arr[3 * v + 2] = hc.b;
        }
      }
      rt.colors.needsUpdate = true;
    }
    invalidate();
  }, [model, baseColor, invalidate]);

  useEffect(() => paint(), [paint, faceColors]);

  /** Repaint a single face (hover changes) without touching the rest of the model. */
  const paintFace = useCallback(
    (tag: number, hovered: boolean) => {
      const c = hovered ? faceHoverColor(baseColor) : new THREE.Color(faceColorsRef.current?.get(tag) ?? baseColor);
      for (const rt of model.meshes) {
        const verts = rt.faceVerts?.get(tag);
        if (!verts || !rt.colors) continue;
        const arr = rt.colors.array as Float32Array;
        for (const v of verts) {
          arr[3 * v] = c.r;
          arr[3 * v + 1] = c.g;
          arr[3 * v + 2] = c.b;
        }
        rt.colors.needsUpdate = true;
      }
      invalidate();
    },
    [model, baseColor, invalidate],
  );

  /** Mark selected and hovered meshes for the SelectionOverlay. Materials are left alone, so real colours stay true. */
  const applyHighlight = useCallback(() => {
    let any = false;
    for (const rt of model.meshes) {
      const sel = selectedRef.current.has(rt.partId);
      const hov = !sel && (hoverPart.current === rt.partId || !!hoverList.current?.has(rt.partId));
      if (sel) rt.mesh.layers.enable(SELECT_LAYER);
      else rt.mesh.layers.disable(SELECT_LAYER);
      if (hov) rt.mesh.layers.enable(HOVER_LAYER);
      else rt.mesh.layers.disable(HOVER_LAYER);
      any ||= sel || hov;
    }
    overlay.current?.setActive(any);
    invalidate();
  }, [model, invalidate]);

  useEffect(() => applyHighlight(), [applyHighlight, selected]);

  useEffect(() => {
    if (!hoverRef) return;
    hoverRef.current = (ids) => {
      hoverList.current = ids ? new Set(ids) : null;
      applyHighlight();
    };
    return () => {
      hoverRef.current = null;
    };
  }, [hoverRef, applyHighlight]);

  // ── Material / render mode ──
  const capActive = !!clipPlane && settings.section.cap && !ghost && (settings.renderMode === "solid" || settings.renderMode === "edges");
  useLayoutEffect(() => {
    const transparent = !!ghost || settings.renderMode === "transparent";
    for (const rt of model.meshes) {
      const m = rt.material;
      const own = asSupplied ? rt.source : null;
      m.metalness = ghost ? 0.1 : (own?.metalness ?? preset.metalness);
      // Supplied mirror finishes (0.06 and up) would show mostly black room here, so metals are kept at satin.
      m.roughness = ghost ? 0.6 : own ? Math.max(own.roughness, own.metalness > 0.5 ? 0.28 : 0) : preset.roughness;
      // With per-face vertex colours the base colour is painted there instead.
      if (rt.colors) m.color.set(0xffffff);
      else m.color.copy(own?.color ?? baseColor);
      if (rt.source) {
        for (const k of MAPS) {
          const tex = own ? rt.source.maps[k] : null;
          if (m[k] !== tex) {
            m[k] = tex;
            m.needsUpdate = true;
          }
        }
        const vc = !!own?.vertexColors;
        if (m.vertexColors !== vc) {
          m.vertexColors = vc;
          m.needsUpdate = true;
        }
      }
      m.wireframe = settings.renderMode === "wireframe" && !ghost;
      const glazed = !transparent && !!own?.transparent;
      m.transparent = transparent || glazed;
      m.opacity = ghost ? ghost.opacity : transparent ? 0.3 : (own?.opacity ?? 1);
      m.depthWrite = !m.transparent;
      // Ghosts (revision overlay) are pulled towards the camera so coplanar faces do not z-fight.
      m.polygonOffset = !!ghost || settings.renderMode === "edges";
      m.polygonOffsetFactor = ghost ? -1 : 1;
      m.polygonOffsetUnits = ghost ? -4 : 1;
      const planes = clipPlane ? [clipPlane] : [];
      if ((m.clippingPlanes?.length ?? 0) !== planes.length) m.needsUpdate = true;
      m.clippingPlanes = planes;
      m.clipShadows = true;
      rt.mesh.renderOrder = ghost ? 10 : capActive ? 6 : 0;
      rt.mesh.castShadow = settings.shadows && !ghost;
      rt.mesh.receiveShadow = settings.shadows && !ghost;

      // Edges overlay (solid + edges)
      if (settings.renderMode === "edges" && !ghost && !rt.edges) {
        const eg = new THREE.EdgesGeometry(rt.mesh.geometry, 25);
        const em = new THREE.LineBasicMaterial({ color: EDGE_COLOR, transparent: true, opacity: 0.6 });
        rt.edges = new THREE.LineSegments(eg, em);
        rt.edges.raycast = () => undefined;
        rt.mesh.add(rt.edges);
      }
      if (rt.edges) {
        rt.edges.visible = settings.renderMode === "edges" && !ghost;
        const em = rt.edges.material as THREE.LineBasicMaterial;
        if ((em.clippingPlanes?.length ?? 0) !== planes.length) em.needsUpdate = true;
        em.clippingPlanes = planes;
      }

      // Section cap stencil passes
      if (capActive && clipPlane) {
        if (!rt.stencil) {
          rt.stencil = makeStencilGroup(rt.mesh.geometry as THREE.BufferGeometry, clipPlane);
          rt.mesh.add(rt.stencil);
        }
        rt.stencil.visible = true;
      } else if (rt.stencil) {
        rt.stencil.visible = false;
      }
    }
    invalidate();
  }, [model, settings.renderMode, settings.shadows, preset, baseColor, asSupplied, ghost, clipPlane, capActive, invalidate]);

  // Note: stencil groups keep a reference to `clipPlane`; the Viewer passes one stable Plane instance
  // and mutates it in place, so they never go stale. They are disposed with the model.

  // ── Visibility ──
  useLayoutEffect(() => {
    for (const p of model.parts) p.node.visible = !hidden.has(p.id);
    invalidate();
  }, [model, hidden, invalidate]);

  // ── Explode: move parts radially from the assembly centroid using part bbox centres ──
  useLayoutEffect(() => {
    const centre = model.worldBox.getCenter(new THREE.Vector3());
    const off = new THREE.Vector3();
    for (const p of model.parts) {
      off.subVectors(p.worldCenter, centre).multiplyScalar(settings.explode * 1.2).applyMatrix3(p.parentInvLinear);
      p.node.position.copy(p.basePosition).add(off);
    }
    model.root.updateMatrixWorld(true);
    invalidate();
  }, [model, settings.explode, invalidate]);

  // Side-by-side offset (revision comparison)
  useLayoutEffect(() => {
    model.root.position.set(...(offset ?? [0, 0, 0]));
    model.root.updateMatrixWorld(true);
    invalidate();
  }, [model, offset, invalidate]);

  // ── Picking ──
  const hit = useCallback(
    (e: ThreeEvent<PointerEvent | MouseEvent>): { it: THREE.Intersection; rt: MeshRuntime } | null => {
      for (const it of e.intersections) {
        const rt = model.byMesh.get(it.object);
        if (!rt || !isShown(it.object)) continue;
        if (clipPlane && clipPlane.distanceToPoint(it.point) < 0) continue;
        return { it, rt };
      }
      return null;
    },
    [model, clipPlane],
  );

  const faceTagOf = (it: THREE.Intersection, rt: MeshRuntime): number | null => {
    if (!rt.faceVerts || !it.face) return null;
    const attr = (rt.mesh.geometry as THREE.BufferGeometry).getAttribute("_face_id") as THREE.BufferAttribute;
    return Math.round(attr.getX(it.face.a));
  };

  const setCursor = (c: string) => {
    if (gl.domElement.style.cursor !== c) gl.domElement.style.cursor = c;
  };

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!interactive) return;
    const h = hit(e);
    if (tool === "pick-faces") {
      const tag = h ? faceTagOf(h.it, h.rt) : null;
      const prev = hoverFace.current?.tag ?? null;
      if (prev !== tag) {
        hoverFace.current = tag == null ? null : { tag };
        if (prev != null) paintFace(prev, false);
        if (tag != null) paintFace(tag, true);
      }
      setCursor(tag == null ? "not-allowed" : "pointer");
    } else if (tool === "select") {
      const id = h?.rt.partId ?? null;
      if (hoverPart.current !== id) {
        hoverPart.current = id;
        applyHighlight();
      }
      setCursor(id ? "pointer" : "auto");
    } else {
      setCursor(h ? "crosshair" : "auto");
    }
    if (h) e.stopPropagation();
  };

  const clearHover = useCallback(() => {
    let changed = false;
    if (hoverPart.current) {
      hoverPart.current = null;
      changed = true;
      applyHighlight();
    }
    if (hoverFace.current) {
      const prev = hoverFace.current.tag;
      hoverFace.current = null;
      changed = true;
      paintFace(prev, false);
    }
    if (changed || gl.domElement.style.cursor) gl.domElement.style.cursor = "";
  }, [applyHighlight, paintFace, gl]);

  // Tool change clears stale hover state.
  useEffect(() => clearHover(), [tool, clearHover]);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive || e.delta > 4) return;
    const h = hit(e);
    if (!h) return;
    e.stopPropagation();
    const { it, rt } = h;
    if (tool === "select") onSelectPart?.(rt.partId);
    else if (tool === "pick-faces") {
      const tag = faceTagOf(it, rt);
      if (tag != null) onFacePick?.(tag, e.shiftKey);
    } else if (tool === "measure-distance" || tool === "measure-angle") {
      const p = it.point.clone();
      if (settings.snapToVertex && it.face) {
        const pos = (rt.mesh.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute;
        let best = Infinity;
        const v = new THREE.Vector3();
        for (const idx of [it.face.a, it.face.b, it.face.c]) {
          v.fromBufferAttribute(pos, idx).applyMatrix4(rt.mesh.matrixWorld);
          const d = v.distanceToSquared(it.point);
          if (d < best) {
            best = d;
            p.copy(v);
          }
        }
      }
      onPick?.({ world: p.toArray() as Vec3, source: worldToSource(model, rt.mesh, p).toArray() as Vec3, partId: rt.partId, faceTag: faceTagOf(it, rt) });
    }
  };

  return (
    <>
    <Bvh key={model.root.uuid}>
      <primitive
        object={model.root}
        onPointerMove={interactive ? onPointerMove : undefined}
        onPointerOut={interactive ? clearHover : undefined}
        onClick={interactive ? onClick : undefined}
      />
    </Bvh>
    {interactive && <SelectionOverlay theme={theme} clipPlane={clipPlane} handleRef={overlay} />}
    </>
  );
}
