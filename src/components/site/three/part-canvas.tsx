"use client";

import { Suspense, useMemo } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import { DRACO_DECODER_PATH } from "@/content/models";
import { StudioLights } from "./studio-lights";

function Model({ src, rotation }: { src: string; rotation: [number, number, number] }) {
  const gltf = useGLTF(src, DRACO_DECODER_PATH);
  const { object, scale } = useMemo(() => {
    const root = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(root);
    const c = box.getCenter(new THREE.Vector3());
    root.position.sub(c);
    const s = box.getSize(new THREE.Vector3());
    const holder = new THREE.Group();
    holder.add(root);
    return { object: holder, scale: 2.35 / Math.max(s.x, s.y, s.z, 1e-6) };
  }, [gltf]);
  return <group rotation={rotation} scale={scale}><primitive object={object} /></group>;
}

/** One of the owner's models, live. Horizontal drag orbits; the page keeps vertical scrolling and the wheel. */
export function PartCanvas({ src, dark = false, rotation = [0, 0, 0] }: { src: string; dark?: boolean; rotation?: [number, number, number] }) {
  return (
    <Canvas frameloop="demand" dpr={[1, 1.75]} camera={{ fov: 28, position: [2.6, 1.7, 4], near: 0.01, far: 100 }} gl={{ antialias: true, alpha: true }} style={{ touchAction: "pan-y" }}>
      <StudioLights tone={dark ? "dark" : "light"} />
      <Suspense fallback={null}><Model src={src} rotation={rotation} /></Suspense>
      <OrbitControls makeDefault enablePan={false} enableZoom={false} />
    </Canvas>
  );
}
