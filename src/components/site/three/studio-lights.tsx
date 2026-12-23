"use client";

import { Environment, Lightformer } from "@react-three/drei";

/**
 * Neutral softbox studio built from Lightformers: crisp reflections on metal without downloading an HDR.
 * `tone` matches a light (paper) or black plate. Lit mainly from one side, like the renders.
 */
export function StudioLights({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <>
      <ambientLight intensity={dark ? 0.35 : 0.5} />
      <directionalLight position={[-5, 6, 4]} intensity={dark ? 2.6 : 2.2} />
      <directionalLight position={[6, 2, -4]} intensity={dark ? 1.1 : 0.5} />
      <Environment resolution={256} frames={1}>
        <color attach="background" args={[dark ? "#161616" : "#dcdcd9"]} />
        <Lightformer form="rect" intensity={dark ? 4 : 2.8} position={[0, 5, -2]} rotation-x={Math.PI / 2} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={dark ? 3.4 : 2.2} position={[-5, 1.5, 1]} rotation-y={Math.PI / 2} scale={[8, 1.8, 1]} />
        <Lightformer form="rect" intensity={dark ? 1.8 : 0.9} position={[5, 1, -1]} rotation-y={-Math.PI / 2} scale={[8, 1, 1]} />
        <Lightformer form="rect" intensity={dark ? 0.2 : 0.05} color="#000000" position={[2, -2, 6]} scale={[6, 2, 1]} />
      </Environment>
    </>
  );
}
