"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Insets, Projection, SavedCamera, StandardView, Vec3 } from "./types";

/**
 * Owns the perspective + orthographic cameras and a single OrbitControls instance.
 * Switching projection copies the pose and converts distance ↔ zoom so the framing is preserved.
 * Camera moves are tweened in useFrame and only invalidate while animating (frameloop="demand").
 *
 * The canvas runs under the panels. `insets` says how much of it they cover: the optical centre is shifted
 * (setViewOffset) so the model sits in the middle of the uncovered area, and fits are computed for that area.
 */

export type CameraRigHandle = {
  fitTo: (box: THREE.Box3, dir?: THREE.Vector3, opts?: { animate?: boolean; entrance?: boolean; /** Points on the model, for a tighter fit than its box. */ points?: THREE.Vector3[] }) => void;
  getCamera: () => SavedCamera;
  setCamera: (c: SavedCamera) => void;
  viewDirection: (v: StandardView) => THREE.Vector3;
};

type Anim = { from: { p: THREE.Vector3; t: THREE.Vector3; z: number }; to: { p: THREE.Vector3; t: THREE.Vector3; z: number }; start: number; dur: number; entrance: boolean };

const FOV = 35;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const FIT_MARGIN = 1.18;
export const ENTRANCE_MS = 1100;

export function CameraRig({
  projection,
  insets,
  handleRef,
}: {
  projection: Projection;
  insets: Insets;
  handleRef: React.MutableRefObject<CameraRigHandle | null>;
}) {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const set = useThree((s) => s.set);
  const invalidate = useThree((s) => s.invalidate);

  const persp = useMemo(() => {
    const c = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1e6);
    c.position.set(300, 240, 300);
    return c;
  }, []);
  const ortho = useMemo(() => {
    const c = new THREE.OrthographicCamera(-1, 1, 1, -1, -1e6, 1e6);
    c.position.set(300, 240, 300);
    return c;
  }, []);
  const controls = useMemo(() => {
    const c = new OrbitControls(persp, gl.domElement);
    c.enableDamping = false;
    c.screenSpacePanning = true;
    c.zoomToCursor = true;
    c.rotateSpeed = 0.8;
    return c;
  }, [persp, gl]);
  const anim = useRef<Anim | null>(null);
  const reduceMotion = useRef(false);
  /** Box of the last automatic fit; cleared as soon as the user moves the camera. */
  const lastFit = useRef<{ box: THREE.Box3; points?: THREE.Vector3[] } | null>(null);
  const offset = useRef({ x: 0, y: 0, ready: false });

  useEffect(() => {
    reduceMotion.current = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const onChange = () => invalidate();
    const onStart = () => {
      anim.current = null;
      lastFit.current = null;
    };
    controls.addEventListener("change", onChange);
    controls.addEventListener("start", onStart);
    set({ controls: controls as unknown as THREE.EventDispatcher<object> });
    return () => {
      controls.removeEventListener("change", onChange);
      controls.removeEventListener("start", onStart);
      controls.dispose();
    };
  }, [controls, invalidate, set]);

  const applyOffset = useMemo(
    () => (w: number, h: number) => {
      // setViewOffset also updates the projection matrix.
      for (const c of [persp, ortho]) c.setViewOffset(w, h, offset.current.x, offset.current.y, w, h);
    },
    [persp, ortho],
  );

  // Keep both cameras' projections in sync with the canvas size.
  useLayoutEffect(() => {
    const w = Math.max(1, size.width);
    const h = Math.max(1, size.height);
    persp.aspect = w / h;
    ortho.left = -w / 2;
    ortho.right = w / 2;
    ortho.top = h / 2;
    ortho.bottom = -h / 2;
    if (!offset.current.ready) offset.current = { x: (insets.right - insets.left) / 2, y: (insets.bottom - insets.top) / 2, ready: true };
    applyOffset(w, h);
    invalidate();
  }, [size.width, size.height, persp, ortho, applyOffset, invalidate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Projection switch: copy pose, convert distance ↔ zoom.
  useLayoutEffect(() => {
    const from = controls.object as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    const to = projection === "perspective" ? persp : ortho;
    if (from !== to) {
      const dist = from.position.distanceTo(controls.target);
      const h = Math.max(1, size.height);
      to.position.copy(from.position);
      to.quaternion.copy(from.quaternion);
      to.up.copy(from.up);
      if (to === ortho) {
        // Visible height at the target in perspective → pixels per mm.
        const visH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
        ortho.zoom = h / Math.max(1e-6, visH);
      } else {
        const visH = h / Math.max(1e-6, (from as THREE.OrthographicCamera).zoom);
        const d = visH / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
        const dir = new THREE.Vector3().subVectors(from.position, controls.target).normalize();
        persp.position.copy(controls.target).addScaledVector(dir, d);
      }
      to.updateProjectionMatrix();
      (controls as unknown as { object: THREE.Camera }).object = to;
      controls.update();
    }
    set({ camera: to });
    invalidate();
  }, [projection, persp, ortho, controls, set, invalidate, size.height]);

  useFrame(() => {
    // Panels opening or closing slide the optical centre across (about 200 ms).
    const ox = (insets.right - insets.left) / 2;
    const oy = (insets.bottom - insets.top) / 2;
    const o = offset.current;
    if (o.x !== ox || o.y !== oy) {
      const k = reduceMotion.current ? 1 : 0.24;
      o.x = Math.abs(ox - o.x) < 0.5 ? ox : o.x + (ox - o.x) * k;
      o.y = Math.abs(oy - o.y) < 0.5 ? oy : o.y + (oy - o.y) * k;
      applyOffset(Math.max(1, size.width), Math.max(1, size.height));
      invalidate();
    }

    const a = anim.current;
    if (!a) return;
    const cam = controls.object as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    const k = a.dur <= 0 ? 1 : Math.min(1, (performance.now() - a.start) / a.dur);
    if (a.entrance) {
      // A newly loaded model settles onto the three-quarter view once.
      const rest = Math.pow(1 - k, 4);
      const rel = a.to.p.clone().sub(a.to.t).applyAxisAngle(THREE.Object3D.DEFAULT_UP, rest * -0.32).multiplyScalar(1 + rest * 0.14);
      cam.position.copy(a.to.t).add(rel);
      controls.target.copy(a.to.t);
      cam.zoom = (cam as THREE.OrthographicCamera).isOrthographicCamera ? a.to.z / (1 + rest * 0.14) : cam.zoom;
      cam.updateProjectionMatrix();
    } else {
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // easeInOutCubic
      cam.position.lerpVectors(a.from.p, a.to.p, e);
      controls.target.lerpVectors(a.from.t, a.to.t, e);
      if ((cam as THREE.OrthographicCamera).isOrthographicCamera) {
        cam.zoom = a.from.z + (a.to.z - a.from.z) * e;
        cam.updateProjectionMatrix();
      }
    }
    controls.update();
    if (k >= 1) anim.current = null;
    invalidate();
  });

  useEffect(() => {
    function animateTo(p: THREE.Vector3, t: THREE.Vector3, z: number, animate = true, entrance = false) {
      const cam = controls.object as THREE.PerspectiveCamera | THREE.OrthographicCamera;
      const instant = !animate || reduceMotion.current;
      anim.current = {
        from: { p: cam.position.clone(), t: controls.target.clone(), z: cam.zoom },
        to: { p, t, z },
        start: performance.now(),
        dur: instant ? 0 : entrance ? ENTRANCE_MS : 450,
        entrance: entrance && !instant,
      };
      invalidate();
    }

    const viewDirection = (v: StandardView): THREE.Vector3 => {
      // World frame, Y up. CAD sources (Z up) are already turned upright by their root matrix and GLB sources are Y up,
      // so the same directions are right for both. The tiny offset keeps OrbitControls away from the pole.
      const dir: Record<StandardView, Vec3> = {
        front: [0, 0, 1],
        back: [0, 0, -1],
        left: [-1, 0, 0],
        right: [1, 0, 0],
        top: [0, 1, 0.0001],
        bottom: [0, -1, 0.0001],
        iso: [1, 0.8, 1],
      };
      return new THREE.Vector3(...dir[v]).normalize();
    };

    const fitTo: CameraRigHandle["fitTo"] = (box, dir, opts) => {
      if (box.isEmpty()) return;
      const centre = box.getCenter(new THREE.Vector3());
      const r = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 1e-3);
      const cam = controls.object as THREE.PerspectiveCamera | THREE.OrthographicCamera;
      const d = dir?.clone().normalize() ?? new THREE.Vector3().subVectors(cam.position, controls.target).normalize();
      if (d.lengthSq() === 0) d.set(1, 1, 1).normalize();

      // Exact framing: project the eight corners into the view and solve for the closest camera that keeps them all
      // inside the uncovered area (a bounding sphere would leave long, thin machines tiny).
      const w = Math.max(1, size.width);
      const h = Math.max(1, size.height);
      const freeW = Math.max(120, w - insets.left - insets.right);
      const freeH = Math.max(120, h - insets.top - insets.bottom);
      const right = new THREE.Vector3().crossVectors(THREE.Object3D.DEFAULT_UP, d);
      if (right.lengthSq() < 1e-9) right.set(1, 0, 0);
      right.normalize();
      const up = new THREE.Vector3().crossVectors(d, right).normalize();
      const tx = (TAN * freeW) / h;
      const ty = (TAN * freeH) / h;
      const v = new THREE.Vector3();
      const pts = opts?.points?.length ? opts.points : Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
      let dist = 0;
      let maxX = 1e-6;
      let maxY = 1e-6;
      // Centre the silhouette (two passes), then frame it.
      for (let pass = 0; pass < 3; pass++) {
        dist = r * 0.4;
        maxX = maxY = 1e-6;
        for (const p of pts) {
          v.copy(p).sub(centre);
          const x = v.dot(right), y = v.dot(up), z = v.dot(d);
          dist = Math.max(dist, z + (Math.abs(x) * FIT_MARGIN) / tx, z + (Math.abs(y) * FIT_MARGIN) / ty);
          maxX = Math.max(maxX, Math.abs(x));
          maxY = Math.max(maxY, Math.abs(y));
        }
        if (pass === 2) break;
        // Recentre on what the camera actually sees at that distance.
        let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity;
        for (const p of pts) {
          v.copy(p).sub(centre);
          const k = dist / Math.max(dist - v.dot(d), dist * 0.05);
          const x = v.dot(right) * k, y = v.dot(up) * k;
          u0 = Math.min(u0, x); u1 = Math.max(u1, x); w0 = Math.min(w0, y); w1 = Math.max(w1, y);
        }
        centre.addScaledVector(right, ((u0 + u1) / 2) * 0.9).addScaledVector(up, ((w0 + w1) / 2) * 0.9);
      }
      persp.near = Math.max(r / 500, 0.01);
      persp.far = r * 200 + dist * 4;
      ortho.near = -r * 200; // zoom does the framing, so the orthographic camera may sit inside the bounds
      ortho.far = persp.far;
      persp.updateProjectionMatrix();
      ortho.updateProjectionMatrix();
      controls.minDistance = r / 200;
      controls.maxDistance = r * 60;
      const zoom = Math.min(freeW / (2 * maxX), freeH / (2 * maxY)) / FIT_MARGIN;
      lastFit.current = { box: box.clone(), points: opts?.points };
      animateTo(centre.clone().addScaledVector(d, dist), centre, zoom, opts?.animate ?? true, opts?.entrance ?? false);
    };

    handleRef.current = {
      viewDirection,
      fitTo,
      getCamera() {
        const cam = controls.object as THREE.PerspectiveCamera | THREE.OrthographicCamera;
        return {
          position: cam.position.toArray() as Vec3,
          target: controls.target.toArray() as Vec3,
          projection: (cam as THREE.OrthographicCamera).isOrthographicCamera ? "orthographic" : "perspective",
          zoom: cam.zoom,
        };
      },
      setCamera(c) {
        lastFit.current = null;
        animateTo(new THREE.Vector3(...c.position), new THREE.Vector3(...c.target), c.zoom);
      },
    };

    // The free area changed and the user has not moved the camera since the last fit: keep the model filling it.
    if (lastFit.current) {
      const a = anim.current;
      const entering = a?.entrance ? a : null;
      fitTo(lastFit.current.box, a ? a.to.p.clone().sub(a.to.t) : new THREE.Vector3().subVectors(controls.object.position, controls.target), { points: lastFit.current.points });
      if (entering) anim.current = { ...anim.current!, start: entering.start, dur: entering.dur, entrance: true };
    }
  }, [controls, persp, ortho, size.width, size.height, insets.left, insets.right, insets.top, insets.bottom, handleRef, invalidate]);

  return null;
}
