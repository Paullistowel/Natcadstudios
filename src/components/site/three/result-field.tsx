"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import { displacementMagnitude, fetchNcsr, ncsrAnalysis, ncsrArray, type NcsrField } from "@/lib/ncsr";
import { legendGradient, srgbToLinear, viridis } from "@/components/studio/viewer/colormap";

/**
 * Same colour map as the Studio (viridis — perceptually uniform, colour-vision-deficiency safe), so a
 * result looks identical on the public site and in the engineering workspace.
 */
const LEGEND_CSS = legendGradient(null);

export type FieldStats = { min: number; max: number; unit: string; label?: string; note?: string; solver?: string; nodeCount: number; triangleCount: number };

/** The scalar shown in previews: von Mises (static), temperature (thermal) or the first mode-shape magnitude (modal). */
function previewScalar(f: NcsrField): { values: Float32Array; label: string; unit: string; note: string; meta?: { min?: number; max?: number } } | null {
  const a = ncsrAnalysis(f.header);
  if (a === "THERMAL_STEADY") {
    const t = ncsrArray(f, "temperature");
    return t ? { values: t, label: "Temperature", unit: f.header.units.temperature ?? "°C", note: "Steady-state nodal temperatures from the result file.", meta: f.header.arrays.temperature } : null;
  }
  if (a === "MODAL") {
    const m = [...(f.header.modes ?? [])].sort((x, y) => x.index - y.index)[0];
    const arr = m ? ncsrArray(f, m.field) : null;
    return arr && m
      ? { values: displacementMagnitude(arr), label: `Mode 1 · ${m.frequencyHz.toPrecision(4)} Hz`, unit: "normalised", note: "Mode-shape amplitude is normalised and has no physical magnitude." }
      : null;
  }
  return f.vonMises ? { values: f.vonMises, label: "von Mises", unit: f.header.units?.stress ?? "MPa", note: "Nodal-averaged surface values from the result file.", meta: f.header.arrays.von_mises } : null;
}

export type FieldState =
  | { status: "none" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; geometry: THREE.BufferGeometry; stats: FieldStats };

/**
 * Load a real NCSR result field (von Mises) and build a vertex-coloured, Y-up, centred geometry
 * scaled so its largest dimension equals `targetSize` scene units.
 */
export function useResultField(fileId: string | null | undefined, targetSize = 3): FieldState {
  const [state, setState] = useState<FieldState>(fileId ? { status: "loading" } : { status: "none" });

  useEffect(() => {
    if (!fileId) {
      setState({ status: "none" });
      return;
    }
    const ctrl = new AbortController();
    setState({ status: "loading" });
    fetchNcsr(`/api/files/${encodeURIComponent(fileId)}`, ctrl.signal)
      .then((f) => {
        const sc = previewScalar(f);
        if (!sc) throw new Error("Result file has no displayable field");
        const meta = sc.meta;
        let min = meta?.min ?? Infinity;
        let max = meta?.max ?? -Infinity;
        if (!Number.isFinite(min) || !Number.isFinite(max)) {
          min = Infinity;
          max = -Infinity;
          for (const v of sc.values) {
            if (v < min) min = v;
            if (v > max) max = v;
          }
        }
        const span = max - min || 1;
        // Colour attributes are linear in three.js; convert the sRGB map so contours are not washed out.
        const colors = new Float32Array(f.header.nodeCount * 3);
        const rgb: [number, number, number] = [0, 0, 0];
        for (let i = 0; i < f.header.nodeCount; i++) {
          viridis((sc.values[i] - min) / span, rgb);
          colors[3 * i] = srgbToLinear(rgb[0]);
          colors[3 * i + 1] = srgbToLinear(rgb[1]);
          colors[3 * i + 2] = srgbToLinear(rgb[2]);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(f.positions), 3));
        geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(f.indices), 1));
        geometry.rotateX(-Math.PI / 2); // CAD Z-up → scene Y-up
        geometry.computeBoundingBox();
        const box = geometry.boundingBox!;
        const size = box.getSize(new THREE.Vector3());
        const centre = box.getCenter(new THREE.Vector3());
        geometry.translate(-centre.x, -centre.y, -centre.z);
        const s = targetSize / Math.max(size.x, size.y, size.z, 1e-6);
        geometry.scale(s, s, s);
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
        setState({
          status: "ready",
          geometry,
          stats: { min, max, unit: sc.unit, label: sc.label, note: sc.note, solver: f.header.solver, nodeCount: f.header.nodeCount, triangleCount: f.header.triangleCount },
        });
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setState({ status: "error", message: err instanceof Error ? err.message : "Could not load result field" });
      });
    return () => ctrl.abort();
  }, [fileId, targetSize]);

  return state;
}

/** Vertical colour legend for a von Mises field. Values come from the result file header. */
export function FieldLegend({ stats, className, tone = "dark" }: { stats: FieldStats; className?: string; tone?: "dark" | "light" }) {
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
  return (
    <figure className={className} aria-label={`${stats.label ?? "von Mises stress"} legend, ${fmt(stats.min)} to ${fmt(stats.max)} ${stats.unit}`}>
      <figcaption className={`mb-2.5 text-[12px] font-medium ${tone === "dark" ? "text-white" : "text-ink"}`}>{stats.label ?? "von Mises"} · {stats.unit}</figcaption>
      <div className="flex gap-2.5 items-stretch h-40">
        <div className="w-2.5 rounded-xs" style={{ background: LEGEND_CSS }} aria-hidden />
        <ol className={`flex flex-col justify-between font-mono text-[11px] ${tone === "dark" ? "text-night-text" : "text-ink-2"}`}>
          {ticks.map((t) => (
            <li key={t}>{fmt(stats.min + (stats.max - stats.min) * t)}</li>
          ))}
        </ol>
      </div>
      <p className={`mt-2 text-[11px] leading-snug max-w-[11rem] ${tone === "dark" ? "text-night-mute" : "text-mist"}`}>{stats.note ?? "Nodal-averaged surface values from the result file."}</p>
    </figure>
  );
}
