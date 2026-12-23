"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { normalise, srgbToLinear, viridis } from "./colormap";
import { probeValues } from "./fields";
import type { ProbeHit, ResultDisplay, Vec3 } from "./types";

/** One mode-shape oscillation every 2 s. */
const ANIM_PERIOD_S = 2;

function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setReduce(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduce(e.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduce;
}

/**
 * Renders the solved surface mesh from the NCSR file (source frame, Z-up, mm) with nodal contour colours.
 * Deformed position = undeformed + scale · u. Nothing here is synthesised: colours come from the
 * nodal arrays the solver wrote, and probe values are read from the nearest node.
 */
export function ResultScene({
  display,
  srcToWorld,
  clipPlane,
  probe,
  onProbe,
  interactive,
}: {
  display: ResultDisplay;
  srcToWorld: THREE.Matrix4;
  clipPlane: THREE.Plane | null;
  probe: ProbeHit | null;
  onProbe: (p: ProbeHit | null) => void;
  interactive: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const { field, values, bands, scale, ghost } = display;
  const reduceMotion = usePrefersReducedMotion();
  // Modal mode shapes oscillate (amplitude = scale); with reduced motion the static max-amplitude shape is shown.
  const animating = !!display.animate && !reduceMotion && scale !== 0 && !!field.displacement;
  const t0 = useRef<number | null>(null);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(field.positions), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(field.header.nodeCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(field.indices), 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }, [field]);

  const ghostGeometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(field.positions, 3));
    g.setIndex(new THREE.BufferAttribute(field.indices, 1));
    return g;
  }, [field]);
  const ghostEdges = useMemo(() => new THREE.EdgesGeometry(ghostGeometry, 30), [ghostGeometry]);

  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.85, side: THREE.DoubleSide }), []);
  const ghostMaterial = useMemo(() => new THREE.MeshBasicMaterial({ color: "#8fa3b3", transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }), []);
  const ghostLineMaterial = useMemo(() => new THREE.LineBasicMaterial({ color: "#a9b4c6", transparent: true, opacity: 0.35 }), []);

  useEffect(
    () => () => {
      geometry.dispose();
      ghostGeometry.dispose();
      ghostEdges.dispose();
    },
    [geometry, ghostGeometry, ghostEdges],
  );
  useEffect(
    () => () => {
      material.dispose();
      ghostMaterial.dispose();
      ghostLineMaterial.dispose();
    },
    [material, ghostMaterial, ghostLineMaterial],
  );

  // Contour colours
  useLayoutEffect(() => {
    const col = geometry.getAttribute("color") as THREE.BufferAttribute;
    const arr = col.array as Float32Array;
    const rgb: [number, number, number] = [0, 0, 0];
    const v = values.values;
    for (let i = 0; i < v.length; i++) {
      viridis(normalise(v[i], values.min, values.max, bands), rgb);
      arr[3 * i] = srgbToLinear(rgb[0]);
      arr[3 * i + 1] = srgbToLinear(rgb[1]);
      arr[3 * i + 2] = srgbToLinear(rgb[2]);
    }
    col.needsUpdate = true;
    invalidate();
  }, [geometry, values, bands, invalidate]);

  // Deformation (static max-amplitude shape; the animation below modulates it)
  useLayoutEffect(() => {
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const p0 = field.positions;
    const d = field.displacement;
    for (let i = 0; i < arr.length; i++) arr[i] = p0[i] + (d && scale ? scale * d[i] : 0);
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    invalidate();
  }, [geometry, field, scale, invalidate]);

  useEffect(() => {
    t0.current = null;
    if (animating) invalidate();
  }, [animating, invalidate]);

  useFrame((state) => {
    if (!animating) return;
    const now = state.clock.getElapsedTime();
    if (t0.current == null) t0.current = now;
    const s = scale * Math.sin((2 * Math.PI * (now - t0.current)) / ANIM_PERIOD_S);
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const p0 = field.positions;
    const d = field.displacement!;
    for (let i = 0; i < arr.length; i++) arr[i] = p0[i] + s * d[i];
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
    invalidate(); // frameloop="demand": keep requesting frames while animating
  });

  // Clipping
  useLayoutEffect(() => {
    const planes = clipPlane ? [clipPlane] : [];
    for (const m of [material, ghostMaterial, ghostLineMaterial]) {
      if ((m.clippingPlanes?.length ?? 0) !== planes.length) m.needsUpdate = true;
      m.clippingPlanes = planes;
    }
    invalidate();
  }, [clipPlane, material, ghostMaterial, ghostLineMaterial, invalidate]);

  const matrix = useMemo(() => srcToWorld.clone(), [srcToWorld]);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive || e.delta > 4) return;
    const it = e.intersections.find((i) => i.object === e.object && (!clipPlane || clipPlane.distanceToPoint(i.point) >= 0));
    if (!it || !it.face) return;
    e.stopPropagation();
    const local = (e.object as THREE.Mesh).worldToLocal(it.point.clone());
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    let node = it.face.a;
    let best = Infinity;
    const v = new THREE.Vector3();
    for (const idx of [it.face.a, it.face.b, it.face.c]) {
      const dd = v.fromBufferAttribute(pos, idx).distanceToSquared(local);
      if (dd < best) {
        best = dd;
        node = idx;
      }
    }
    const world = v.fromBufferAttribute(pos, node).applyMatrix4((e.object as THREE.Mesh).matrixWorld).toArray() as Vec3;
    const src: Vec3 = [field.positions[3 * node], field.positions[3 * node + 1], field.positions[3 * node + 2]];
    const out = probeValues(field, node);
    out[values.key] = values.values[node];
    onProbe({ node, source: src, world, values: out });
  };

  return (
    <group>
      <group matrixAutoUpdate={false} matrix={matrix}>
        <mesh geometry={geometry} material={material} onClick={interactive ? onClick : undefined} onPointerMissed={undefined} />
        {ghost && scale !== 0 && (
          <>
            <mesh geometry={ghostGeometry} material={ghostMaterial} raycast={() => undefined} />
            <lineSegments geometry={ghostEdges} material={ghostLineMaterial} raycast={() => undefined} />
          </>
        )}
      </group>
      {probe && (
        <group position={probe.world}>
          <mesh raycast={() => undefined} renderOrder={10}>
            <sphereGeometry args={[Math.max(0.4, (geometry.boundingSphere?.radius ?? 100) * 0.008), 16, 12]} />
            <meshBasicMaterial color="#ffffff" depthTest={false} />
          </mesh>
          <Html center style={{ pointerEvents: "none", transform: "translate(0, -22px)" }} zIndexRange={[20, 0]}>
            <div className="whitespace-nowrap rounded-xs border border-studio-line bg-studio-bg/90 px-1.5 py-0.5 font-mono text-[11px] text-studio-text">
              {formatProbe(probe.values[values.key])} {values.unit}
            </div>
          </Html>
        </group>
      )}
    </group>
  );
}

export function formatProbe(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  return a !== 0 && (a < 1e-3 || a >= 1e5) ? v.toExponential(3) : v.toPrecision(4);
}
