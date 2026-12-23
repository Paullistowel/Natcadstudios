import type { NcsrField } from "@/lib/ncsr";
import type { FieldValues } from "./fields";

export type Vec3 = [number, number, number];

export type RenderMode = "solid" | "wireframe" | "transparent" | "edges";
/** "source" = the materials that came with the file. Sources without any (STEP, STL …) show as aluminium. */
export type MaterialPreset = "source" | "aluminium" | "steel" | "polymer" | "clay";
export type StudioTheme = "dark" | "light";
/**
 * "studio" = one hard side key with deep falloff (default) · "environment" = broad even light, for reading form ·
 * "night" = two lights from behind, for silhouettes. Result contours ignore this and always use neutral light.
 */
export type LightingPreset = "studio" | "environment" | "night";
/** Pixels of the canvas covered by panels; the model is framed in what is left. */
export type Insets = { left: number; right: number; top: number; bottom: number };
export type Projection = "perspective" | "orthographic";
export type Axis = "x" | "y" | "z";
export type StandardView = "front" | "back" | "left" | "right" | "top" | "bottom" | "iso";
export type Tool = "select" | "measure-distance" | "measure-angle" | "pick-faces" | "probe";

export type SectionSettings = { enabled: boolean; axis: Axis; /** 0..1 across the model extent along the axis */ offset: number; flip: boolean; cap: boolean };

export type ViewSettings = {
  renderMode: RenderMode;
  materialPreset: MaterialPreset;
  /** Colour override (hex) or null for the preset colour. */
  color: string | null;
  lighting: LightingPreset;
  envIntensity: number;
  shadows: boolean;
  grid: boolean;
  axes: boolean;
  projection: Projection;
  /** 0..1 explode factor */
  explode: number;
  section: SectionSettings;
  snapToVertex: boolean;
};

export const DEFAULT_SETTINGS: ViewSettings = {
  renderMode: "solid",
  materialPreset: "source",
  color: null,
  lighting: "studio",
  envIntensity: 1,
  shadows: true,
  grid: true,
  axes: false,
  projection: "perspective",
  explode: 0,
  section: { enabled: false, axis: "x", offset: 0.5, flip: false, cap: true },
  snapToVertex: false,
};

export const MATERIAL_PRESETS: Record<MaterialPreset, { label: string; color: string; metalness: number; roughness: number }> = {
  source: { label: "As supplied", color: "#c3c8cf", metalness: 0.85, roughness: 0.38 },
  aluminium: { label: "Brushed aluminium", color: "#c3c8cf", metalness: 0.85, roughness: 0.38 },
  steel: { label: "Steel", color: "#8a9099", metalness: 0.9, roughness: 0.3 },
  polymer: { label: "Graphite polymer", color: "#3a3e45", metalness: 0.05, roughness: 0.62 },
  clay: { label: "Clay", color: "#cdc4b6", metalness: 0, roughness: 0.92 },
};

/** Part discovered in the viewer GLB (one node per solid). */
export type ViewerPart = { id: string; label: string; faceTags: number[]; triangles: number; worldCenter: Vec3 };

export type LoadedModelInfo = {
  parts: ViewerPart[];
  triangles: number;
  hasFaceIds: boolean;
  /** World-space bounding box (Y-up) of the unexploded model. */
  worldMin: Vec3;
  worldMax: Vec3;
  /** Column-major 4x4 mapping source CAD coordinates (Z-up, mm) to world (Y-up). */
  srcToWorld: number[];
};

export type PickedPoint = { world: Vec3; source: Vec3; partId: string | null; faceTag: number | null };

export type Measurement =
  | { id: string; kind: "distance"; points: [PickedPoint, PickedPoint]; value: number; delta: Vec3 }
  | { id: string; kind: "angle"; points: [PickedPoint, PickedPoint, PickedPoint]; value: number };

export type SavedCamera = { position: Vec3; target: Vec3; projection: Projection; zoom: number };

export type FaceInfo = { tag: number; partId: string | null; area: number; centroid: Vec3; normal: Vec3 };

/** Arrow drawn in the viewport for a load (source frame). */
export type LoadArrow = { id: string; origin: Vec3; direction: Vec3; color: string };

/** Static: von_mises, u_*. Thermal: temperature, q_* (heat flux). Modal: u_* hold the selected mode shape. */
export type ResultFieldKey = "von_mises" | "u_mag" | "ux" | "uy" | "uz" | "temperature" | "q_mag" | "qx" | "qy" | "qz";

export type ResultDisplay = {
  field: NcsrField;
  values: FieldValues;
  bands: number | null;
  /** Deformation scale factor applied to nodal displacements (0 = undeformed). */
  scale: number;
  ghost: boolean;
  /** Modal results: oscillate the deformation as sin(ωt)·scale (ignored under prefers-reduced-motion). */
  animate?: boolean;
};

export type ProbeHit = { node: number; source: Vec3; world: Vec3; values: Partial<Record<ResultFieldKey, number | null>> };

export type ViewerApi = {
  fit: () => void;
  setView: (v: StandardView) => void;
  reset: () => void;
  /** Frame the given parts, keeping the current direction. */
  fitParts: (ids: string[]) => void;
  /** Highlight parts from outside the canvas (assembly tree). Does not re-render React. */
  hover: (ids: string[] | null) => void;
  screenshot: () => string | null;
  getCamera: () => SavedCamera;
  setCamera: (c: SavedCamera) => void;
  faceInfo: (tags: number[]) => FaceInfo | null;
};
