"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { DRACO_DECODER_PATH } from "@/content/models";
import { StudioLights } from "./studio-lights";
import { useResultField } from "./result-field";
import { useScene } from "../inner/scene";

export type TurnProps = {
  /** Y rotation at the start and end of the scene, in degrees. */
  from?: number; to?: number;
  /** Fixed tilt about X, in degrees. */
  tilt?: number;
  /** Position as a fraction of the visible width / height, on wide and on narrow screens. */
  at?: [number, number]; atNarrow?: [number, number];
  /** Size as a fraction of the shorter visible side. */
  size?: number; sizeEnd?: number;
  dark?: boolean;
};

/** Turns, places and scales its child as the scene scrolls; redraws only when progress changes. */
function Turning({ from = -30, to = 150, tilt = 14, at = [0.18, 0], atNarrow = [0, 0.14], size = 1, sizeEnd, unit, children }: TurnProps & { unit: number; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const scene = useScene();
  const { invalidate, viewport } = useThree();
  useEffect(() => {
    const narrow = viewport.width < viewport.height;
    const [x, y] = narrow ? atNarrow : at;
    const side = Math.min(viewport.width, viewport.height);
    const apply = () => {
      const p = scene?.value ?? 0.35;
      const o = g.current;
      if (!o) return;
      o.rotation.set(THREE.MathUtils.degToRad(tilt), THREE.MathUtils.degToRad(from + (to - from) * p), 0);
      o.position.set(x * viewport.width, y * viewport.height, 0);
      o.scale.setScalar(((size + ((sizeEnd ?? size) - size) * p) * side) / unit);
      invalidate();
    };
    apply();
    scene?.listeners.add(apply);
    return () => void scene?.listeners.delete(apply);
  }, [scene, viewport.width, viewport.height, from, to, tilt, at, atNarrow, size, sizeEnd, unit, invalidate]);
  return <group ref={g}>{children}</group>;
}

function PartMesh({ src, ...turn }: TurnProps & { src: string }) {
  const gltf = useGLTF(src, DRACO_DECODER_PATH);
  const object = useMemo(() => {
    const root = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(root);
    root.position.sub(box.getCenter(new THREE.Vector3()));
    const s = box.getSize(new THREE.Vector3());
    const holder = new THREE.Group();
    holder.add(root);
    holder.scale.setScalar(1 / Math.max(s.x, s.y, s.z, 1e-6));
    return holder;
  }, [gltf]);
  return <Turning {...turn} unit={1}><primitive object={object} /></Turning>;
}

function Frame({ dark, children }: { dark?: boolean; children: React.ReactNode }) {
  return (
    <Canvas frameloop="demand" dpr={[1, 1.75]} camera={{ fov: 24, position: [0, 0, 6], near: 0.1, far: 50 }} gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <StudioLights tone={dark ? "dark" : "light"} />
      <Suspense fallback={null}>{children}</Suspense>
    </Canvas>
  );
}

/** One of the owner's models with its own materials, turned by scroll. */
export function TurnPart({ src, dark, ...turn }: TurnProps & { src: string }) {
  return <Frame dark={dark}><PartMesh src={src} {...turn} /></Frame>;
}

/** A recorded solver field in viridis, turned by scroll. */
export function TurnField({ fileId, dark, ...turn }: TurnProps & { fileId: string }) {
  const f = useResultField(fileId, 1);
  if (f.status === "error") return <p className="absolute bottom-24 right-10 text-[13px]">The result field could not be loaded.</p>;
  if (f.status !== "ready") return null;
  return <Frame dark={dark}><Turning {...turn} unit={1}><mesh geometry={f.geometry}><meshStandardMaterial vertexColors roughness={0.55} metalness={0.05} side={THREE.DoubleSide} /></mesh></Turning></Frame>;
}
