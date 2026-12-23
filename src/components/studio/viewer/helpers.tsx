"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Html, Lightformer, Line } from "@react-three/drei";
import { ENTRANCE_MS } from "./camera-rig";
import type { LightingPreset, LoadArrow, Measurement, PickedPoint, StudioTheme, Vec3 } from "./types";

/** "Nice" grid cell (1/2/5 × 10^n mm) giving roughly 10–20 cells across the model. */
export function gridCell(extent: number) {
  const raw = Math.max(extent, 1e-3) / 12;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** Scene colours per theme: a blue-black hangar, or a cool white one. */
export const SCENE = {
  dark: { edge: "#060b11", mid: "#0f1c28", core: "#24394b", floor: "#5f86a5", grid: "#a8d4f2", gridAlpha: 0.13, shadow: 0.7, line: "#ffffff", halo: "#000000" },
  light: { edge: "#c9d5df", mid: "#e2eaf0", core: "#fbfdfe", floor: "#ffffff", grid: "#0f3a57", gridAlpha: 0.13, shadow: 0.36, line: "#000000", halo: "#ffffff" },
} as const;

/** Background plate: a wide, soft falloff around the model, baked once into a small canvas texture. */
export function Backdrop({ theme }: { theme: StudioTheme }) {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d");
    const { edge, mid, core } = SCENE[theme];
    let texture: THREE.CanvasTexture | null = null;
    if (g) {
      g.fillStyle = edge;
      g.fillRect(0, 0, 512, 512);
      const rad = g.createRadialGradient(256, 250, 0, 256, 250, 330);
      rad.addColorStop(0, core);
      rad.addColorStop(0.55, mid);
      rad.addColorStop(1, edge);
      g.fillStyle = rad;
      g.fillRect(0, 0, 512, 512);
      // One level of noise per pixel stops the falloff from banding.
      const img = g.getImageData(0, 0, 512, 512);
      let seed = 7;
      for (let i = 0; i < img.data.length; i += 4) {
        seed = (seed * 16807) % 2147483647;
        const n = (seed % 3) - 1;
        img.data[i] += n;
        img.data[i + 1] += n;
        img.data[i + 2] += n;
      }
      g.putImageData(img, 0, 0);
      texture = new THREE.CanvasTexture(c);
      texture.colorSpace = THREE.SRGBColorSpace;
    }
    const prev = scene.background;
    scene.background = texture ?? new THREE.Color(edge);
    invalidate();
    return () => {
      scene.background = prev;
      texture?.dispose();
    };
  }, [scene, theme, invalidate]);
  return null;
}

const RIG = {
  studio: { key: 1.8, fill: 0.35, rim: 1.1, ambient: { dark: 0.05, light: 0.3 }, env: { dark: 1.0, light: 1.0 } },
  environment: { key: 1.0, fill: 0.7, rim: 0.4, ambient: { dark: 0.3, light: 0.55 }, env: { dark: 1.15, light: 1.15 } },
  night: { key: 0.25, fill: 0.15, rim: 3.2, ambient: { dark: 0.03, light: 0.18 }, env: { dark: 0.55, light: 0.6 } },
} as const;

type Lobe = [azimuth: number, elevation: number, width: number, height: number, intensity: number];
/** Soft boxes seen in reflections, as angles from the camera side (+Z). Negative azimuth is camera left. */
const LOBES: Record<LightingPreset, Lobe[]> = {
  studio: [[-1.05, 0.55, 0.62, 0.7, 2.6], [2.25, 0.35, 0.22, 0.85, 4.2], [0.2, 1.45, 0.9, 0.42, 0.9], [0.75, 0.1, 0.5, 0.6, 0.35]],
  environment: [[-1.2, 0.6, 0.8, 0.8, 1.5], [1.2, 0.6, 0.8, 0.8, 1.5], [0, 1.5, 2, 0.6, 1.6], [Math.PI, 0.4, 0.9, 0.6, 1.1]],
  night: [[-2.3, 0.4, 0.25, 0.9, 6], [2.3, 0.4, 0.25, 0.9, 6], [0, 1.5, 0.8, 0.4, 0.4]],
};

/** A graded room with feathered soft boxes. Hard-edged panels would show as white rectangles on polished parts. */
function SoftRoom({ preset, theme }: { preset: LightingPreset; theme: StudioTheme }) {
  const material = useMemo(() => {
    const dark = theme === "dark";
    const lobes = LOBES[preset];
    const k = preset === "environment" ? 1.7 : preset === "night" ? 0.45 : 1;
    const c = (hex: string) => new THREE.Color(hex).multiplyScalar(k);
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uLow: { value: c(dark ? "#10181f" : "#8d959c") },
        uMid: { value: c(dark ? "#2b3742" : "#b4bcc3") },
        uHigh: { value: c(dark ? "#5c6b77" : "#e2e7eb") },
        uAngle: { value: lobes.map((l) => new THREE.Vector4(l[0], l[1], l[2], l[3])) },
        uPower: { value: lobes.map((l) => l[4] * (dark ? 1 : 0.8)) },
      },
      vertexShader: "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uHigh; uniform vec4 uAngle[${lobes.length}]; uniform float uPower[${lobes.length}];
        varying vec3 vD;
        void main() {
          vec3 d = normalize(vD);
          float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, d.z);
          vec3 c = mix(mix(uLow, uMid, smoothstep(-0.9, 0.05, el)), uHigh, smoothstep(0.0, 1.4, el));
          for (int i = 0; i < ${lobes.length}; i++) {
            float da = az - uAngle[i].x; da = atan(sin(da), cos(da)) * cos(el);
            vec2 q = vec2(da / uAngle[i].z, (el - uAngle[i].y) / uAngle[i].w);
            c += uPower[i] * exp(-pow(dot(q, q), 1.6));
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
  }, [preset, theme]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh scale={30} material={material}>
      <sphereGeometry args={[1, 48, 24]} />
    </mesh>
  );
}

/**
 * Product-photograph lighting. The key, rim and reflections keep their position relative to the camera, as if the
 * part were on a turntable in front of a fixed set, so the shaping holds from every side.
 *
 * Contours (`neutral`) instead use the fixed, even rig they have always had, so colour maps read identically in
 * both themes and under every preset.
 */
export function Lights({ preset, theme, envIntensity, shadows, box, neutral, enterKey }: { preset: LightingPreset; theme: StudioTheme; envIntensity: number; shadows: boolean; box: THREE.Box3; neutral: boolean; enterKey: string | null }) {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const sphere = useMemo(() => box.getBoundingSphere(new THREE.Sphere()), [box]);
  const r = Math.max(sphere.radius, 1);
  const c = sphere.center;
  const { key, fill, rimA, rimB } = useMemo(() => {
    const d = () => new THREE.DirectionalLight("#ffffff", 1);
    return { key: d(), fill: d(), rimA: d(), rimB: d() };
  }, []);
  const rig = RIG[preset];
  const entered = useRef<{ key: string | null; at: number }>({ key: null, at: 0 });

  useEffect(() => {
    for (const l of [key, fill, rimA, rimB]) {
      l.target.position.copy(c);
      l.target.updateMatrixWorld();
    }
    const cam = key.shadow.camera as THREE.OrthographicCamera;
    cam.left = cam.bottom = -r * 1.5;
    cam.right = cam.top = r * 1.5;
    cam.near = r * 0.1;
    cam.far = r * 8;
    cam.updateProjectionMatrix();
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 3;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = r * 0.004;
    invalidate();
  }, [key, fill, rimA, rimB, c, r, invalidate]);
  useEffect(() => {
    key.castShadow = shadows && !neutral;
    invalidate();
  }, [key, shadows, neutral, invalidate]);

  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    // Light comes up once, with the arrival of a new model.
    if (entered.current.key !== enterKey) entered.current = { key: enterKey, at: performance.now() };
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const k = neutral || reduce || !enterKey ? 1 : Math.min(1, (performance.now() - entered.current.at) / ENTRANCE_MS);
    const rise = k * k * (3 - 2 * k);
    if (k < 1) invalidate();

    camera.getWorldDirection(dir).negate();
    const az = neutral ? 0 : Math.atan2(dir.x, dir.z);
    const place = (l: THREE.DirectionalLight, azimuth: number, elevation: number) => {
      const a = az + azimuth;
      l.position.set(c.x + Math.sin(a) * Math.cos(elevation) * r * 3, c.y + Math.sin(elevation) * r * 3, c.z + Math.cos(a) * Math.cos(elevation) * r * 3);
    };
    if (neutral) {
      key.position.set(c.x + r * 1.6, c.y + r * 2.4, c.z + r * 1.3);
      fill.position.set(c.x - r * 2, c.y + r, c.z - r * 1.2);
      rimA.position.set(c.x, c.y + r * 0.8, c.z - r * 2.5);
      key.intensity = 2.2;
      fill.intensity = 0.7;
      rimA.intensity = 1.1;
      rimB.intensity = 0;
      scene.environmentIntensity = 0.48;
    } else {
      place(key, -0.95, 0.72);
      place(fill, 1.0, 0.25);
      place(rimA, 2.5, 0.5);
      place(rimB, -2.5, 0.35);
      key.intensity = rig.key * rise;
      fill.intensity = rig.fill * rise;
      rimA.intensity = rig.rim * rise;
      rimB.intensity = preset === "night" ? rig.rim * rise : 0;
      scene.environmentIntensity = rig.env[theme] * envIntensity * (0.12 + 0.88 * rise);
    }
    scene.environmentRotation.set(0, -az, 0);
  });

  const setKey = `${neutral ? "neutral" : preset}-${neutral ? "" : theme}`;
  return (
    <>
      <ambientLight intensity={neutral ? 0.25 : rig.ambient[theme]} />
      {[key, fill, rimA, rimB].map((l, i) => (
        <group key={i}>
          <primitive object={l} />
          <primitive object={l.target} />
        </group>
      ))}
      {/* Reflections: a local set of soft boxes, no network HDRIs. +Z is the camera side. */}
      <Environment key={setKey} resolution={256} frames={1}>
        {neutral ? (
          <>
            <Lightformer form="rect" intensity={2.5} position={[0, 5, -6]} scale={[10, 4, 1]} />
            <Lightformer form="rect" intensity={1.2} position={[-6, 2, 2]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} />
            <Lightformer form="rect" intensity={1.5} position={[6, 3, 1]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} />
            <Lightformer form="ring" intensity={1} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={3} />
          </>
        ) : (
          <SoftRoom preset={preset} theme={theme} />
        )}
        {neutral && (
          <mesh scale={30}>
            <sphereGeometry args={[1, 32, 16]} />
            <meshBasicMaterial color="#181818" side={THREE.BackSide} />
          </mesh>
        )}
      </Environment>
    </>
  );
}

/** The floor: a pool of light that fades out, the shadow that falls on it, and a measured grid (real mm cells). */
export function Floor({ box, theme, grid, shadows }: { box: THREE.Box3; theme: StudioTheme; grid: boolean; shadows: boolean }) {
  const centre = useMemo(() => box.getCenter(new THREE.Vector3()), [box]);
  const extent = useMemo(() => {
    const s = box.getSize(new THREE.Vector3());
    return Math.max(s.x, s.z, s.length() * 0.35, 1);
  }, [box]);
  const r = box.getBoundingSphere(new THREE.Sphere()).radius;
  const span = extent * 3.2;
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uCell: { value: 1 }, uRadius: { value: 1 }, uGrid: { value: new THREE.Color() }, uGridAlpha: { value: 0 }, uFloor: { value: new THREE.Color() } },
        vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: /* glsl */ `
          uniform float uCell; uniform float uRadius; uniform vec3 uGrid; uniform float uGridAlpha; uniform vec3 uFloor;
          varying vec2 vP;
          float line(float cell, float w) {
            vec2 q = vP / cell; vec2 fw = fwidth(q);
            vec2 g = abs(fract(q - 0.5) - 0.5) / max(fw, vec2(1e-6));
            float a = 1.0 - min(min(g.x, g.y) / w, 1.0);
            return a * (1.0 - smoothstep(0.25, 0.6, max(fw.x, fw.y)));
          }
          void main() {
            float d = length(vP) / uRadius;
            float fade = pow(clamp(1.0 - d, 0.0, 1.0), 1.4);
            float g = max(line(uCell, 1.0) * 0.55, line(uCell * 5.0, 1.0)) * uGridAlpha * fade;
            float pool = 0.42 * pow(clamp(1.0 - d * 1.25, 0.0, 1.0), 2.0);
            if (!gl_FrontFacing) pool = 0.0;
            float a = g + pool * (1.0 - g);
            if (a < 0.002) discard;
            gl_FragColor = vec4((uGrid * g + uFloor * pool * (1.0 - g)) / a, a);
          }`,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  const c = SCENE[theme];
  material.uniforms.uCell.value = gridCell(extent);
  material.uniforms.uRadius.value = span / 2;
  // The shader writes display values directly, so colours must stay in sRGB.
  (material.uniforms.uGrid.value as THREE.Color).setStyle(c.grid, THREE.LinearSRGBColorSpace);
  (material.uniforms.uFloor.value as THREE.Color).setStyle(c.floor, THREE.LinearSRGBColorSpace);
  material.uniforms.uGridAlpha.value = grid ? c.gridAlpha * 2 : 0;
  const y = box.min.y - r * 0.004;
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[centre.x, y - r * 0.001, centre.z]} material={material} raycast={() => undefined} renderOrder={-2}>
        <planeGeometry args={[span, span]} />
      </mesh>
      {shadows && (
        <mesh rotation-x={-Math.PI / 2} position={[centre.x, y, centre.z]} receiveShadow raycast={() => undefined} renderOrder={-1}>
          <planeGeometry args={[span * 1.4, span * 1.4]} />
          <shadowMaterial opacity={c.shadow} depthWrite={false} />
        </mesh>
      )}
    </>
  );
}

export function Axes({ box, srcToWorld }: { box: THREE.Box3; srcToWorld: THREE.Matrix4 }) {
  const size = useMemo(() => box.getSize(new THREE.Vector3()), [box]);

  const axisLen = Math.max(size.length() * 0.22, 1);
  const origin = useMemo(() => new THREE.Vector3(box.min.x, box.min.y, box.max.z), [box]);
  const axisDefs: { label: string; color: string; dir: THREE.Vector3 }[] = useMemo(
    () => [
      { label: "X", color: "#e5484d", dir: new THREE.Vector3(1, 0, 0).transformDirection(srcToWorld) },
      { label: "Y", color: "#46a758", dir: new THREE.Vector3(0, 1, 0).transformDirection(srcToWorld) },
      { label: "Z", color: "#5b8def", dir: new THREE.Vector3(0, 0, 1).transformDirection(srcToWorld) },
    ],
    [srcToWorld],
  );

  return (
    <>
      {axisDefs.map((a) => {
          const end = origin.clone().addScaledVector(a.dir, axisLen);
          return (
            <group key={a.label}>
              <Line points={[origin.toArray(), end.toArray()]} color={a.color} lineWidth={2} depthTest={false} renderOrder={5} />
              <Html position={end.toArray()} center zIndexRange={[15, 0]} style={{ pointerEvents: "none" }}>
                <span className="font-mono text-[11px] font-semibold" style={{ color: a.color }}>
                  {a.label}
                </span>
              </Html>
            </group>
          );
        })}
    </>
  );
}

/** Drafting hatch for cut faces: thin 45° lines on a light ground, the drawing convention for a sectioned solid. */
function hatchTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#d9d9d6";
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = "#1b1b1b";
  g.lineWidth = 5;
  for (const o of [-64, 0, 64]) {
    g.beginPath();
    g.moveTo(o - 8, 72);
    g.lineTo(o + 72, -8);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Outline of the section plane; the stencil cap itself is drawn here too. */
export function SectionVisual({ plane, box, cap, theme }: { plane: THREE.Plane; box: THREE.Box3; cap: boolean; theme: StudioTheme }) {
  const invalidate = useThree((s) => s.invalidate);
  const r = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 1);
  const centre = box.getCenter(new THREE.Vector3());
  const point = plane.projectPoint(centre, new THREE.Vector3());
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), plane.normal.clone().negate());
  const s = r * 1.15;
  const outline: Vec3[] = [
    [-s, -s, 0],
    [s, -s, 0],
    [s, s, 0],
    [-s, s, 0],
    [-s, -s, 0],
  ];
  const capMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: hatchTexture(),
        side: THREE.DoubleSide,
        stencilWrite: true,
        stencilRef: 0,
        stencilFunc: THREE.NotEqualStencilFunc,
        stencilFail: THREE.ReplaceStencilOp,
        stencilZFail: THREE.ReplaceStencilOp,
        stencilZPass: THREE.ReplaceStencilOp,
      }),
    [],
  );
  useEffect(() => () => {
    capMat.map?.dispose();
    capMat.dispose();
  }, [capMat]);
  const rep = Math.round(s / (r * 0.03));
  capMat.map!.repeat.set(rep, rep);
  const line = SCENE[theme].line;
  useEffect(() => invalidate());
  return (
    <group position={point} quaternion={quat}>
      {cap && (
        <mesh
          material={capMat}
          renderOrder={1.1}
          raycast={() => undefined}
          onAfterRender={(renderer) => renderer.clearStencil()}
        >
          <planeGeometry args={[s * 2, s * 2]} />
        </mesh>
      )}
      <mesh raycast={() => undefined} renderOrder={7}>
        <planeGeometry args={[s * 2, s * 2]} />
        <meshBasicMaterial color={line} transparent opacity={0.035} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <Line points={outline} color={line} lineWidth={1} transparent opacity={0.55} />
    </group>
  );
}

function mid(a: Vec3, b: Vec3): Vec3 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

export function MeasureOverlay({ measurements, pending, scale, theme }: { measurements: Measurement[]; pending: PickedPoint[]; scale: number; theme: StudioTheme }) {
  const dot = Math.max(scale * 0.004, 0.02);
  const { line, halo } = SCENE[theme];
  // Every mark is drawn twice, light on dark, so it reads over any material.
  const dotAt = (p: Vec3, key: string) => (
    <group key={key} position={p}>
      <mesh raycast={() => undefined} renderOrder={9}>
        <sphereGeometry args={[dot * 1.7, 16, 12]} />
        <meshBasicMaterial color={halo} depthTest={false} transparent toneMapped={false} />
      </mesh>
      <mesh raycast={() => undefined} renderOrder={11}>
        <sphereGeometry args={[dot, 16, 12]} />
        <meshBasicMaterial color={line} depthTest={false} transparent toneMapped={false} />
      </mesh>
    </group>
  );
  return (
    <group>
      {measurements.map((m, i) => {
        const pts = m.points.map((p) => p.world);
        const labelPos = m.kind === "distance" ? mid(pts[0], pts[1]) : pts[1];
        return (
          <group key={m.id}>
            {pts.map((p, k) => dotAt(p, `d${k}`))}
            <Line points={pts} color={halo} lineWidth={4.5} depthTest={false} transparent renderOrder={9} />
            <Line points={pts} color={line} lineWidth={1.75} depthTest={false} transparent renderOrder={10} />
            <Html position={labelPos} center zIndexRange={[16, 0]} style={{ pointerEvents: "none" }}>
              <span className="block -translate-y-5 whitespace-nowrap rounded-md bg-studio-text px-2 py-1 font-mono text-[12px] leading-none text-studio-bg">
                M{i + 1} {m.kind === "distance" ? `${m.value.toFixed(3)} mm` : `${m.value.toFixed(2)}°`}
              </span>
            </Html>
          </group>
        );
      })}
      {pending.map((p, k) => dotAt(p.world, `p${k}`))}
      {pending.length > 1 && <Line points={pending.map((p) => p.world)} color={line} lineWidth={1.25} dashed dashSize={dot * 3} gapSize={dot * 2} depthTest={false} transparent renderOrder={10} />}
    </group>
  );
}

export function LoadArrows({ arrows, srcToWorld, length }: { arrows: LoadArrow[]; srcToWorld: THREE.Matrix4; length: number }) {
  const objs = useMemo(
    () =>
      arrows.map((a) => {
        const dir = new THREE.Vector3(...a.direction).transformDirection(srcToWorld);
        const tip = new THREE.Vector3(...a.origin).applyMatrix4(srcToWorld);
        // Arrow points at the face: start one length away, ending at the centroid.
        const origin = tip.clone().addScaledVector(dir, -length);
        const h = new THREE.ArrowHelper(dir, origin, length, new THREE.Color(a.color), length * 0.22, length * 0.1);
        h.traverse((o) => {
          o.raycast = () => undefined;
          o.renderOrder = 8;
          const m = (o as THREE.Mesh).material as THREE.Material | undefined;
          if (m) m.depthTest = false;
        });
        return h;
      }),
    [arrows, srcToWorld, length],
  );
  useEffect(() => () => objs.forEach((o) => o.dispose()), [objs]);
  return (
    <>
      {objs.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
    </>
  );
}
