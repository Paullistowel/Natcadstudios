"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { DRACO_DECODER_PATH } from "@/content/models";
import { FieldLegend, useResultField } from "@/components/site/three/result-field";

const DPR: [number, number] = [1, 2];

/** Drag to orbit, never zoom: the wheel and vertical swipes keep scrolling the page. */
function Orbit({ target }: { target?: [number, number, number] }) {
  const el = useThree((s) => s.gl.domElement);
  useEffect(() => {
    const t = setTimeout(() => { el.style.touchAction = "pan-y"; }, 0);
    return () => clearTimeout(t);
  }, [el]);
  return <OrbitControls makeDefault enableZoom={false} enablePan={false} rotateSpeed={0.7} target={target} minPolarAngle={0.3} maxPolarAngle={2.2} />;
}

/** Strip lights for bare metal: one hard key from the left, a thin rim on the right, black elsewhere. */
function StripLights() {
  return (
    <>
      <directionalLight position={[-4, 6, 5]} intensity={1.4} />
      <directionalLight position={[5, 2, -4]} intensity={0.9} />
      <Environment resolution={256} frames={1}>
        <color attach="background" args={["#5d7486"]} />
        <Lightformer form="rect" intensity={5} position={[-6, 2, 2]} rotation-y={Math.PI / 2} scale={[8, 2.4, 1]} />
        <Lightformer form="rect" intensity={2.4} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={2} position={[6, 1, -2]} rotation-y={-Math.PI / 2} scale={[8, 0.7, 1]} />
      </Environment>
    </>
  );
}

/* ── Solver field ─────────────────────────────────────────────────────────────────────────────────────── */

function Field({ geometry, ready }: { geometry: THREE.BufferGeometry; ready: () => void }) {
  const cb = useRef(ready);
  const frames = useRef(0);
  useFrame(({ invalidate }) => {
    if (frames.current > 2) return;
    if (++frames.current === 3) cb.current();
    else invalidate();
  });
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors roughness={0.7} metalness={0} side={THREE.DoubleSide} />
    </mesh>
  );
}

export function FieldScene({ fileId, ready }: { fileId: string; ready: () => void }) {
  const field = useResultField(fileId, 2);
  if (field.status !== "ready") return null;
  return (
    <>
      <Canvas flat frameloop="demand" dpr={DPR} camera={{ fov: 24, position: [3.7, 2.1, 4.3] }} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}>
        <ambientLight intensity={1.7} />
        <directionalLight position={[3, 6, 5]} intensity={1.7} />
        <Field geometry={field.geometry} ready={ready} />
        <Orbit />
      </Canvas>
      <FieldLegend stats={field.stats} tone="light" className="absolute left-0 top-0 [&>p]:hidden [&_.eyebrow]:font-sans [&_.eyebrow]:text-[13px] [&_.eyebrow]:normal-case [&_.eyebrow]:tracking-normal [&_.eyebrow]:text-ink" />
    </>
  );
}

/* ── Gearbox ──────────────────────────────────────────────────────────────────────────────────────────── */

export type PartRef = { id: string; number: string; name: string };

/** "CHM-420-503_MGB_Planetary_Ring_Gear-1" → CHM-420-503, "Planetary ring gear". */
function readPart(raw: string, id: string): PartRef {
  const [number, ...rest] = raw.replace(/-?\d+$/, (m) => (/^-\d+$/.test(m) ? "" : m)).split("_");
  const words = rest.filter((w) => w !== "MGB" && !/^\d|x\d/.test(w)).join(" ");
  const name = words.replace(/\b([A-Z][a-z]+)\b/g, (w) => w.toLowerCase());
  return { id, number, name: name ? name[0].toUpperCase() + name.slice(1) : number };
}

type Body = { mesh: THREE.Mesh; ref: PartRef; base: THREE.Vector3; move: THREE.Vector3; material: THREE.Material };

function useGearbox(url: string) {
  const [state, setState] = useState<{ root: THREE.Object3D; bodies: Body[] } | null>(null);
  useEffect(() => {
    let alive = true;
    const draco = new DRACOLoader().setDecoderPath(DRACO_DECODER_PATH);
    new GLTFLoader().setDRACOLoader(draco).load(url, (gltf) => {
      draco.dispose();
      if (!alive) return;
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      const scale = 2 / size.y;
      const bodies: Body[] = [];
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        // A body may be split into primitives; the named node is the mesh or its parent.
        const named = /^CHM/.test(mesh.name) ? mesh : /^CHM/.test(mesh.parent?.name ?? "") ? mesh.parent! : mesh;
        const c = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()).sub(centre);
        const inInput = /Input_Module/.test(mesh.parent?.name ?? "") || /Input_Module/.test(mesh.parent?.parent?.name ?? "");
        // Stacked parts lift along the main axis in assembly order; input modules draw outward on their own axis.
        const h = c.y / size.y;
        const world = new THREE.Vector3(0, h * size.y * 1.5, 0);
        if (/Main_Case/.test(named.name)) world.y -= size.y * 0.55;
        if (/Upper_Cover/.test(named.name)) world.y += size.y * 0.42;
        if (/Sump/.test(named.name)) world.y -= size.y * 0.5;
        const radial = new THREE.Vector3(c.x, 0, c.z);
        if (inInput) world.add(radial.multiplyScalar(0.75));
        else if (/Planet_(Gear|Pin|Bearing)/.test(named.name)) world.add(radial.multiplyScalar(0.7));
        else if (/TTO/.test(named.name)) world.add(radial.multiplyScalar(0.6));
        const inv = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(mesh.parent!.matrixWorld).invert());
        const src = mesh.material as THREE.MeshStandardMaterial;
        const light = src.color ? src.color.getHSL({ h: 0, s: 0, l: 0 }).l : 0.6;
        const material = new THREE.MeshStandardMaterial({ color: new THREE.Color().setScalar(THREE.MathUtils.clamp(0.16 + light * 0.75, 0.2, 0.8)), metalness: 0.9, roughness: 0.34 });
        mesh.material = material;
        bodies.push({ mesh, ref: readPart(named.name, mesh.uuid), base: mesh.position.clone(), move: world.applyMatrix3(inv), material });
      });
      const holder = new THREE.Group();
      root.position.copy(centre).multiplyScalar(-1);
      holder.add(root);
      holder.scale.setScalar(scale);
      setState({ root: holder, bodies });
    });
    return () => { alive = false; };
  }, [url]);
  useEffect(() => () => state?.bodies.forEach((b) => { b.mesh.geometry.dispose(); b.material.dispose(); }), [state]);
  return state;
}

function Gearbox({ url, spread, selected, onSelect, ready }: { url: string; spread: number; selected: string | null; onSelect: (p: PartRef | null) => void; ready: () => void }) {
  const model = useGearbox(url);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const cur = useRef(0);
  const shown = useRef(false);
  const cb = useRef(ready);
  const pick = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.55, metalness: 0, roughness: 0.6 }), []);
  useEffect(() => () => pick.dispose(), [pick]);
  useEffect(() => invalidate(), [spread, invalidate]);
  useEffect(() => {
    model?.bodies.forEach((b) => { b.mesh.material = b.ref.id === selected ? pick : b.material; });
    invalidate();
  }, [model, selected, pick, invalidate]);
  useFrame(({ size }, dt) => {
    if (!model) return;
    const d = spread - cur.current;
    cur.current = Math.abs(d) < 0.001 ? spread : cur.current + d * Math.min(1, dt * 7);
    for (const b of model.bodies) b.mesh.position.copy(b.base).addScaledVector(b.move, cur.current);
    // Step back as the assembly opens, so it stays inside the frame at every setting.
    const dist = (6.1 + cur.current * 6.4) * Math.max(1, 1.2 / (size.width / size.height));
    camera.position.setLength(dist);
    if (cur.current !== spread) invalidate();
    if (!shown.current) { shown.current = true; cb.current(); }
  });
  if (!model) return null;
  return (
    <primitive
      object={model.root}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 4) return;
        e.stopPropagation();
        const b = model.bodies.find((x) => x.mesh === e.object);
        onSelect(b && b.ref.id !== selected ? b.ref : null);
      }}
      onPointerMissed={() => onSelect(null)}
    />
  );
}

export function GearboxScene(props: Parameters<typeof Gearbox>[0]) {
  return (
    <Canvas frameloop="demand" dpr={DPR} camera={{ fov: 26, position: [3.6, 2.7, 4.6] }} gl={{ antialias: true, alpha: true }}>
      <StripLights />
      <Gearbox {...props} />
      <Orbit />
    </Canvas>
  );
}
