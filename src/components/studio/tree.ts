import type { PartNode } from "@/lib/models/types";
import type { ViewerPart } from "./viewer/types";

/**
 * Assembly structure for the Structure pane. CAD exports name components "CHM-420-505_MGB_Planet_Pin-3": drawing
 * number, name, instance. Labels are split into those parts for display, and repeated instances are gathered under
 * one line with a quantity, as in a bill of materials. The original label is always kept in `label`.
 */
export type TreeItem = {
  id: string;
  /** Label exactly as written in the source file. */
  label: string;
  name: string;
  number: string | null;
  instance: number | null;
  /** True for a quantity line that only exists here, not in the file. */
  group: boolean;
  volume: number | null;
  size: [number, number, number] | null;
  faces: number;
  triangles: number | null;
  children: TreeItem[];
  inViewer: boolean;
};

export function parseLabel(raw: string): { name: string; number: string | null; instance: number | null } {
  let rest = raw.trim();
  let number: string | null = null;
  const n = rest.match(/^([A-Z]{2,5}-\d{2,4}-\d{2,4}[A-Z]?)(?:[_\s-]+(.+))?$/);
  if (n && n[2]) {
    number = n[1];
    rest = n[2];
  }
  let instance: number | null = null;
  const i = rest.match(/^(.*[^\d\s-])\s*(?:-|<|\s|\()(\d{1,4})[>)]?$/);
  if (i) {
    rest = i[1];
    instance = Number(i[2]);
  }
  // "Bolt 3 (M8)": instance in the middle, size at the end.
  const mid = instance == null ? rest.match(/^(.*[^\d\s])\s+(\d{1,4})\s+(\(.+\))$/) : null;
  if (mid) {
    rest = `${mid[1]} ${mid[3]}`;
    instance = Number(mid[2]);
  }
  return { name: rest.replace(/_/g, " ").replace(/\s+/g, " ").trim() || raw, number, instance };
}

/** Name of a single part, with its instance number when it has one. */
export const fullName = (t: Pick<TreeItem, "name" | "instance" | "group">) => (t.instance != null && !t.group ? `${t.name} ${t.instance}` : t.name);

/** Merge the engine's part_tree (labels, volumes, hierarchy) with the parts actually present in the GLB. */
export function buildTree(partTree: PartNode[], viewerParts: ViewerPart[] | null): TreeItem[] {
  const byId = new Map((viewerParts ?? []).map((p) => [p.id, p]));
  const seen = new Set<string>();
  const walk = (n: PartNode): TreeItem => {
    seen.add(n.id);
    const vp = byId.get(n.id);
    const label = n.label || vp?.label || n.id;
    const b = n.bbox;
    return {
      id: n.id,
      label,
      ...parseLabel(label),
      group: false,
      volume: n.volume ?? null,
      size: b ? (b.size ?? [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]]) : null,
      faces: n.faces?.length ?? vp?.faceTags.length ?? 0,
      triangles: vp?.triangles ?? null,
      children: groupInstances((n.children ?? []).map(walk)),
      inViewer: !!vp,
    };
  };
  const items = partTree.map(walk);
  for (const vp of viewerParts ?? []) {
    if (seen.has(vp.id)) continue;
    items.push({ id: vp.id, label: vp.label, ...parseLabel(vp.label), group: false, volume: null, size: null, faces: vp.faceTags.length, triangles: vp.triangles, children: [], inViewer: true });
  }
  return groupInstances(items);
}

/** Gather repeated leaf instances into quantity lines. Skipped when every sibling shares one name ("Body 1 … 26"). */
function groupInstances(items: TreeItem[]): TreeItem[] {
  const buckets = new Map<string, TreeItem[]>();
  for (const t of items) {
    const key = t.children.length || t.instance == null ? `#${t.id}` : `${t.number ?? ""}|${t.name}`;
    const b = buckets.get(key);
    if (b) b.push(t);
    else buckets.set(key, [t]);
  }
  if (buckets.size < 2) return items;
  return [...buckets.entries()].map(([key, b]) => {
    if (b.length === 1) return b[0].instance == null || b[0].children.length ? b[0] : { ...b[0], instance: null };
    const sorted = [...b].sort((x, y) => (x.instance ?? 0) - (y.instance ?? 0));
    return { ...sorted[0], id: `group:${key}`, label: sorted[0].name, instance: null, group: true, volume: null, size: null, faces: 0, triangles: sorted.every((x) => x.triangles != null) ? sorted.reduce((s, x) => s + x.triangles!, 0) : null, children: sorted, inViewer: false };
  });
}

/** Real node ids at and below an item (quantity lines have no id of their own in the model). */
export function descendants(item: TreeItem): string[] {
  return [...(item.group ? [] : [item.id]), ...item.children.flatMap(descendants)];
}

/** Ids that correspond to geometry. */
export function leaves(item: TreeItem): string[] {
  return item.children.length ? item.children.flatMap(leaves) : [item.id];
}

export function findItem(items: TreeItem[], id: string): { item: TreeItem; path: string[] } | null {
  for (const it of items) {
    if (it.id === id) return { item: it, path: [] };
    const f = findItem(it.children, id);
    if (f) return { item: f.item, path: [it.id, ...f.path] };
  }
  return null;
}

export const countParts = (items: TreeItem[]) => items.reduce((s, i) => s + leaves(i).length, 0);
