import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import type { FaceInfo, LoadedModelInfo, Vec3 } from "./types";

/**
 * Loads an engine viewer GLB (CONTRACTS §3) and prepares it for interactive use:
 *  - one "part" per glTF node carrying `extras.partId` (falls back to one part per mesh),
 *  - own MeshStandardMaterial per mesh (so render mode / clipping are per-mesh); GLB sources keep their materials
 *    and textures, remembered in `source` so a display preset can be applied and undone,
 *  - a vertex colour attribute used for B-rep face highlighting (B-rep sources only),
 *  - a face-tag → vertex index map from the `_face_id` attribute (B-rep sources only).
 * STEP/STL: vertices are in source CAD coordinates and the root matrix converts Z-up → Y-up.
 * GLB: the original file under a root that scales metres to mm; its source frame is that Y-up mm frame.
 * Draco is decoded by the local decoder in /public/draco, so nothing is fetched from a CDN.
 */

export type SourceLook = {
  color: THREE.Color;
  metalness: number;
  roughness: number;
  opacity: number;
  transparent: boolean;
  vertexColors: boolean;
  maps: Record<(typeof MAPS)[number], THREE.Texture | null>;
};

export const MAPS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"] as const;

export type MeshRuntime = {
  mesh: THREE.Mesh;
  partId: string;
  material: THREE.MeshStandardMaterial;
  /** Look supplied with the file, or null when it had none (every STEP/STL source). */
  source: SourceLook | null;
  /** Per-vertex colours for face highlighting; null when the mesh has no B-rep faces. */
  colors: THREE.BufferAttribute | null;
  /** Vertex indices for each B-rep face tag (null for mesh-only sources). */
  faceVerts: Map<number, number[]> | null;
  edges: THREE.LineSegments | null;
  stencil: THREE.Group | null;
  /** Mesh-local → source CAD frame, captured before any explode offset. */
  localToSource: THREE.Matrix4;
};

export type PartRuntime = {
  id: string;
  label: string;
  node: THREE.Object3D;
  meshes: MeshRuntime[];
  faceTags: number[];
  triangles: number;
  basePosition: THREE.Vector3;
  /** Converts a world-space offset into the node's parent space. */
  parentInvLinear: THREE.Matrix3;
  worldCenter: THREE.Vector3;
};

export type LoadedModel = {
  root: THREE.Group;
  parts: PartRuntime[];
  meshes: MeshRuntime[];
  byMesh: Map<THREE.Object3D, MeshRuntime>;
  partById: Map<string, PartRuntime>;
  info: LoadedModelInfo;
  srcToWorld: THREE.Matrix4;
  worldBox: THREE.Box3;
  sourceBox: THREE.Box3;
  faceInfo: (tags: number[]) => FaceInfo | null;
  dispose: () => void;
};

const PART_RE = /^(solid|mesh)-/;

function lookOf(m: THREE.MeshStandardMaterial): SourceLook {
  return {
    color: m.color.clone(), metalness: m.metalness, roughness: m.roughness, opacity: m.opacity, transparent: m.transparent,
    vertexColors: m.vertexColors, maps: Object.fromEntries(MAPS.map((k) => [k, m[k]])) as SourceLook["maps"],
  };
}

function triangleCount(g: THREE.BufferGeometry) {
  return g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
}

/** Real transfer progress of the viewer GLB (bytes from the response stream), then the parse phase. */
export type GlbProgress = { phase: "download" | "parse"; loaded: number; total: number | null };

/** Reads the body as a stream so progress reflects bytes actually received (Content-Length when sent). */
async function readWithProgress(res: Response, onProgress?: (p: GlbProgress) => void): Promise<ArrayBuffer> {
  const len = Number(res.headers.get("Content-Length"));
  const total = Number.isFinite(len) && len > 0 && !res.headers.get("Content-Encoding") ? len : null;
  if (!onProgress || !res.body) return res.arrayBuffer();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  onProgress({ phase: "download", loaded, total });
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress({ phase: "download", loaded, total });
  }
  const out = new Uint8Array(loaded);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.byteLength;
  }
  return out.buffer;
}

/** One decoder for the whole session: its workers are reused and the 200 kB of WASM is only fetched for Draco files. */
let draco: DRACOLoader | null = null;
function gltfLoader() {
  draco ??= new DRACOLoader().setDecoderPath("/draco/").setWorkerLimit(4);
  return new GLTFLoader().setDRACOLoader(draco);
}

export async function loadViewerGlb(url: string, signal?: AbortSignal, onProgress?: (p: GlbProgress) => void): Promise<LoadedModel> {
  const res = await fetch(url, { credentials: "same-origin", signal });
  if (!res.ok) throw new Error(res.status === 404 ? "The viewer file for this revision is not available." : `Viewer file failed to load (${res.status}).`);
  const buf = await readWithProgress(res, onProgress);
  onProgress?.({ phase: "parse", loaded: buf.byteLength, total: buf.byteLength });
  const gltf = await gltfLoader().parseAsync(buf, "");
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  return prepareModel(gltf.scene);
}

export function prepareModel(scene: THREE.Group): LoadedModel {
  const root = new THREE.Group();
  root.add(scene);
  root.updateMatrixWorld(true);

  // ── Discover parts ──
  // Part markers are leaves of the assembly (the engine guarantees it), however deep the tree above them is.
  // Whatever sits under a marker belongs to it; meshes under none become parts of their own.
  const partNodes: THREE.Object3D[] = [];
  const orphanMeshes: THREE.Mesh[] = [];
  let yUp = false;
  let ownMaterials = false;
  const discover = (o: THREE.Object3D) => {
    if (o.userData?.sourceUpAxis === "Y") yUp = true;
    if (o.userData?.source === "GLB" || o.userData?.source === "GLTF") ownMaterials = true;
    if (typeof o.userData?.partId === "string" || PART_RE.test(o.name)) return void partNodes.push(o);
    if ((o as THREE.Mesh).isMesh) orphanMeshes.push(o as THREE.Mesh);
    o.children.forEach(discover);
  };
  discover(scene);
  partNodes.push(...orphanMeshes);

  const meshes: MeshRuntime[] = [];
  const parts: PartRuntime[] = [];
  const byMesh = new Map<THREE.Object3D, MeshRuntime>();
  const usedIds = new Set<string>();
  const loadedMaterials = new Set<THREE.Material>();
  const worldBox = new THREE.Box3();
  let srcToWorld: THREE.Matrix4 | null = yUp ? new THREE.Matrix4() : null;
  let hasFaceIds = false;

  partNodes.forEach((node, i) => {
    let id = typeof node.userData?.partId === "string" ? node.userData.partId : node.name || `part-${i + 1}`;
    while (usedIds.has(id)) id = `${id}-${i}`;
    usedIds.add(id);
    const label = typeof node.userData?.label === "string" ? node.userData.label : node.name || id;
    const declaredTags: number[] = Array.isArray(node.userData?.faceTags) ? node.userData.faceTags.filter((n: unknown) => typeof n === "number") : [];
    const part: PartRuntime = {
      id,
      label,
      node,
      meshes: [],
      faceTags: [],
      triangles: 0,
      basePosition: node.position.clone(),
      parentInvLinear: new THREE.Matrix3().setFromMatrix4(node.parent ? node.parent.matrixWorld.clone().invert() : new THREE.Matrix4()),
      worldCenter: new THREE.Vector3(),
    };
    const tags = new Set<number>(declaredTags);
    node.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g = mesh.geometry as THREE.BufferGeometry;
      if (!g.attributes.normal) g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const old = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      loadedMaterials.add(old);
      const source = ownMaterials && old.isMeshStandardMaterial ? lookOf(old) : null;
      const material = source ? old.clone() : new THREE.MeshStandardMaterial({ metalness: 0.8, roughness: 0.4 });
      material.side = THREE.DoubleSide;
      mesh.material = material;
      let colors: THREE.BufferAttribute | null = null;
      let faceVerts: Map<number, number[]> | null = null;
      const fid = g.getAttribute("_face_id") as THREE.BufferAttribute | undefined;
      if (fid) {
        hasFaceIds = true;
        colors = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3);
        colors.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute("color", colors);
        material.vertexColors = true;
        faceVerts = new Map();
        for (let v = 0; v < fid.count; v++) {
          const tag = Math.round(fid.getX(v));
          let arr = faceVerts.get(tag);
          if (!arr) faceVerts.set(tag, (arr = []));
          arr.push(v);
          tags.add(tag);
        }
      }
      if (!srcToWorld) srcToWorld = mesh.matrixWorld.clone();
      const localToSource = srcToWorld.clone().invert().multiply(mesh.matrixWorld);
      const rt: MeshRuntime = { mesh, partId: id, material, source, colors, faceVerts, edges: null, stencil: null, localToSource };
      meshes.push(rt);
      part.meshes.push(rt);
      byMesh.set(mesh, rt);
      part.triangles += triangleCount(g);
    });
    part.faceTags = [...tags].sort((a, b) => a - b);
    // Exact box: assemblies hold parts at every angle, where a box around a rotated box reads too large.
    const box = new THREE.Box3().setFromObject(node, true);
    worldBox.union(box);
    box.getCenter(part.worldCenter);
    parts.push(part);
  });

  const s2w: THREE.Matrix4 = srcToWorld ?? new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const sourceBox = worldBox.clone().applyMatrix4(s2w.clone().invert()); // a quarter turn, so this stays exact
  const partById = new Map(parts.map((p) => [p.id, p]));
  const faceCache = new Map<number, { area: number; c: THREE.Vector3; n: THREE.Vector3; partId: string } | null>();

  function faceStats(tag: number) {
    if (faceCache.has(tag)) return faceCache.get(tag)!;
    const c = new THREE.Vector3();
    const n = new THREE.Vector3();
    let area = 0;
    let partId = "";
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), cr = new THREE.Vector3(), tmp = new THREE.Vector3();
    const toSource = new THREE.Matrix4();
    for (const rt of meshes) {
      if (!rt.faceVerts?.has(tag)) continue;
      partId = rt.partId;
      const g = rt.mesh.geometry as THREE.BufferGeometry;
      const pos = g.attributes.position as THREE.BufferAttribute;
      const fid = g.getAttribute("_face_id") as THREE.BufferAttribute;
      // Mesh-local → source frame (identity when the GLB follows the contract).
      toSource.copy(rt.localToSource);
      const idx = g.index;
      const tri = idx ? idx.count / 3 : pos.count / 3;
      for (let t = 0; t < tri; t++) {
        const i0 = idx ? idx.getX(3 * t) : 3 * t;
        if (Math.round(fid.getX(i0)) !== tag) continue;
        const i1 = idx ? idx.getX(3 * t + 1) : 3 * t + 1;
        const i2 = idx ? idx.getX(3 * t + 2) : 3 * t + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(toSource);
        b.fromBufferAttribute(pos, i1).applyMatrix4(toSource);
        d.fromBufferAttribute(pos, i2).applyMatrix4(toSource);
        cr.subVectors(b, a).cross(tmp.subVectors(d, a));
        const ar = cr.length() / 2;
        if (ar === 0) continue;
        area += ar;
        n.add(cr); // area-weighted (|cr| = 2·area)
        c.addScaledVector(a.add(b).add(d), ar / 3);
      }
    }
    const out = area > 0 ? { area, c: c.divideScalar(area), n: n.normalize(), partId } : null;
    faceCache.set(tag, out);
    return out;
  }

  const info: LoadedModelInfo = {
    parts: parts.map((p) => ({ id: p.id, label: p.label, faceTags: p.faceTags, triangles: p.triangles, worldCenter: p.worldCenter.toArray() as Vec3 })),
    triangles: parts.reduce((s, p) => s + p.triangles, 0),
    hasFaceIds,
    worldMin: worldBox.min.toArray() as Vec3,
    worldMax: worldBox.max.toArray() as Vec3,
    srcToWorld: s2w.toArray(),
  };

  return {
    root,
    parts,
    meshes,
    byMesh,
    partById,
    info,
    srcToWorld: s2w,
    worldBox,
    sourceBox,
    faceInfo(tags) {
      let area = 0;
      const c = new THREE.Vector3();
      const n = new THREE.Vector3();
      let partId: string | null = null;
      for (const t of tags) {
        const s = faceStats(t);
        if (!s) continue;
        area += s.area;
        c.addScaledVector(s.c, s.area);
        n.addScaledVector(s.n, s.area);
        partId ??= s.partId;
      }
      if (area === 0) return null;
      c.divideScalar(area);
      if (n.lengthSq() > 0) n.normalize();
      return { tag: tags[0], partId, area, centroid: c.toArray() as Vec3, normal: n.toArray() as Vec3 };
    },
    dispose() {
      loadedMaterials.forEach(disposeMaterial); // also frees the textures the per-mesh clones share
      for (const rt of meshes) {
        rt.mesh.geometry.dispose();
        rt.material.dispose();
        if (rt.edges) {
          rt.edges.geometry.dispose();
          (rt.edges.material as THREE.Material).dispose();
        }
        if (rt.stencil) rt.stencil.children.forEach((c) => ((c as THREE.Mesh).material as THREE.Material).dispose());
      }
    },
  };
}

export function disposeMaterial(m: THREE.Material) {
  for (const v of Object.values(m as unknown as Record<string, unknown>)) {
    if (v && typeof v === "object" && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
  }
  m.dispose();
}

/** World point on a mesh → source CAD frame (Z-up, mm), independent of explode offsets. */
export function worldToSource(model: LoadedModel, mesh: THREE.Object3D, world: THREE.Vector3): THREE.Vector3 {
  const rt = model.byMesh.get(mesh);
  const local = mesh.worldToLocal(world.clone());
  return rt ? local.applyMatrix4(rt.localToSource) : world.clone().applyMatrix4(model.srcToWorld.clone().invert());
}
