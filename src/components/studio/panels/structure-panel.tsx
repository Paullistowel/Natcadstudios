"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Eye, EyeOff, Search, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fmtFixed, fmtInt, fmtNum } from "@/lib/models/types";
import { countParts, findItem, fullName, leaves, type TreeItem } from "../tree";
import { KV } from "../ui";

type Row = { item: TreeItem; depth: number; pos: number; of: number; parent: string | null };

/**
 * Assembly structure as a searchable, keyboard-driven tree. Built for several hundred parts: repeated instances sit
 * under quantity lines, search opens the branches it matches, and only visible branches are rendered.
 */
export function StructurePanel({
  items,
  hidden,
  selected,
  onSelect,
  onToggleHidden,
  onShowAll,
  onHover,
  onZoom,
}: {
  items: TreeItem[];
  hidden: ReadonlySet<string>;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onToggleHidden: (ids: string[], hide: boolean) => void;
  onShowAll: () => void;
  onHover: (ids: string[] | null) => void;
  onZoom: (ids: string[]) => void;
}) {
  const total = useMemo(() => countParts(items), [items]);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const q = query.trim().toLowerCase();

  // Selecting in the viewport opens the branch and brings the row into view.
  useEffect(() => {
    if (!selected) return;
    const f = findItem(items, selected);
    if (!f) return;
    if (f.path.length) setOpen((o) => new Set([...o, ...f.path]));
    setCursor(selected);
    const raf = requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(raf);
  }, [selected, items]);

  const { rows, matches } = useMemo(() => {
    const out: Row[] = [];
    const hit = (t: TreeItem) => fullName(t).toLowerCase().includes(q) || t.label.toLowerCase().includes(q) || !!t.number?.toLowerCase().includes(q);
    let matches = 0;
    const filter = (list: TreeItem[]): TreeItem[] =>
      list.flatMap((t) => {
        if (hit(t)) {
          matches += leaves(t).length;
          return [t];
        }
        const kids = filter(t.children);
        return kids.length ? [{ ...t, children: kids }] : [];
      });
    const shown = q ? filter(items) : items;
    const walk = (list: TreeItem[], depth: number, parent: string | null) =>
      list.forEach((item, i) => {
        out.push({ item, depth, pos: i + 1, of: list.length, parent });
        if (item.children.length && (open.has(item.id) || (q && !hit(item)))) walk(item.children, depth + 1, item.id);
      });
    walk(shown, 0, null);
    return { rows: out, matches };
  }, [items, open, q]);

  const current = rows.find((r) => r.item.id === cursor) ?? rows[0] ?? null;
  const focusRow = (r: Row | undefined) => {
    if (!r) return;
    setCursor(r.item.id);
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(r.item.id)}"]`)?.focus());
  };
  const setBranch = (id: string, on: boolean) =>
    setOpen((o) => {
      const n = new Set(o);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const isHidden = (t: TreeItem) => leaves(t).every((id) => hidden.has(id));

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !current) return;
    const i = rows.indexOf(current);
    const t = current.item;
    const expanded = t.children.length > 0 && rows[i + 1]?.parent === t.id;
    const act: Record<string, () => void> = {
      ArrowDown: () => focusRow(rows[i + 1]),
      ArrowUp: () => focusRow(rows[i - 1]),
      Home: () => focusRow(rows[0]),
      End: () => focusRow(rows[rows.length - 1]),
      PageDown: () => focusRow(rows[Math.min(rows.length - 1, i + 12)]),
      PageUp: () => focusRow(rows[Math.max(0, i - 12)]),
      ArrowRight: () => (t.children.length && !expanded ? setBranch(t.id, true) : expanded ? focusRow(rows[i + 1]) : undefined),
      ArrowLeft: () => (expanded ? setBranch(t.id, false) : focusRow(rows.find((r) => r.item.id === current.parent))),
      Enter: () => onSelect(selected === t.id ? null : t.id),
      " ": () => onToggleHidden(leaves(t), !isHidden(t)),
      z: () => onZoom(leaves(t)),
    };
    const fn = act[e.key];
    if (!fn) return;
    e.preventDefault();
    e.stopPropagation();
    fn();
  };

  const sel = selected ? findItem(items, selected)?.item : null;

  if (items.length === 0) return <p className="px-5 py-5 text-[13px] text-studio-mute">No parts loaded.</p>;
  return (
    <div className="flex flex-col min-h-0 flex-auto">
      <div className="flex items-center border-b border-studio-line shrink-0">
        <Search className="size-4 ml-5 text-studio-mute shrink-0" aria-hidden />
        <input
          type="text"
          role="searchbox"
          aria-label="Find a part by name or number"
          placeholder="Find a part"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              focusRow(rows[0]);
            } else if (e.key === "Enter" && rows[0]) onSelect((rows.find((r) => !r.item.group) ?? rows[0]).item.id);
            else if (e.key === "Escape" && query) {
              e.stopPropagation();
              setQuery("");
            }
          }}
          className="h-11 min-w-0 flex-1 bg-transparent px-2.5 text-[13px] text-studio-text placeholder:text-studio-mute outline-none focus-visible:outline-none"
        />
        {query && (
          <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="size-9 grid place-items-center text-studio-mute hover:text-studio-text">
            <X className="size-4" aria-hidden />
          </button>
        )}
        <span className="pr-5 pl-2 font-mono text-[12px] text-studio-mute whitespace-nowrap" aria-live="polite">{q ? `${matches} / ${total}` : ""}</span>
      </div>

      {hidden.size > 0 && (
        <div className="flex items-center justify-between px-5 h-9 max-md:h-11 border-b border-studio-line text-[13px] shrink-0">
          <span className="text-studio-mute">{items.flatMap(leaves).filter((id) => hidden.has(id)).length} hidden</span>
          <button type="button" onClick={onShowAll} className="font-medium text-studio-text underline underline-offset-[3px] decoration-studio-metal hover:decoration-studio-text">Show all</button>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="px-5 py-5 text-[13px] text-studio-mute">No part matches “{query}”.</p>
      ) : (
        <ul ref={listRef} role="tree" aria-label="Assembly structure" onKeyDown={onKeyDown} onPointerLeave={() => onHover(null)} className="flex-auto min-h-0 overflow-y-auto overscroll-contain py-1.5">
          {rows.map(({ item: t, depth, pos, of, parent }, i) => {
            const on = selected === t.id;
            const off = isHidden(t);
            const expanded = t.children.length > 0 && rows[i + 1]?.parent === t.id;
            const name = fullName(t);
            return (
              <li
                key={`${parent ?? ""}/${t.id}`}
                role="treeitem"
                data-row={t.id}
                aria-level={depth + 1}
                aria-posinset={pos}
                aria-setsize={of}
                aria-selected={on}
                aria-expanded={t.children.length ? expanded : undefined}
                aria-label={`${name}${t.number ? `, ${t.number}` : ""}${t.children.length ? `, ${leaves(t).length} parts` : ""}${off ? ", hidden" : ""}`}
                tabIndex={current?.item.id === t.id ? 0 : -1}
                title={t.label}
                onPointerEnter={(e) => e.pointerType === "mouse" && onHover(leaves(t))}
                onFocus={(e) => e.target === e.currentTarget && setCursor(t.id)}
                onClick={() => {
                  setCursor(t.id);
                  onSelect(on ? null : t.id);
                }}
                onDoubleClick={() => onZoom(leaves(t))}
                className={cn(
                  "group mx-2 rounded-[10px] flex items-center h-8 max-md:h-11 pr-1.5 text-[13px] cursor-default select-none outline-offset-[-2px]",
                  on ? "bg-studio-cyan text-studio-bg focus-visible:outline-studio-text" : "text-studio-text hover:bg-studio-text/[0.07]",
                )}
                style={{ paddingLeft: 2 + depth * 16 }}
              >
                <span
                  aria-hidden
                  onClick={(e) => {
                    if (!t.children.length) return;
                    e.stopPropagation();
                    setBranch(t.id, !expanded);
                  }}
                  className={cn("size-7 grid place-items-center shrink-0", !t.children.length && "invisible")}
                >
                  <ChevronRight className={cn("size-3.5 transition-transform duration-150", expanded && "rotate-90")} />
                </span>
                <span className={cn("flex-1 min-w-0 truncate", off && "opacity-45 line-through decoration-1")}>{name}</span>
                <span className={cn("pl-3 font-mono text-[11.5px] shrink-0", on ? "opacity-75" : "text-studio-mute")}>
                  {t.children.length ? `×${leaves(t).length}` : null}
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={off ? `Show ${name}` : `Hide ${name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleHidden(leaves(t), !off);
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
                  className={cn("ml-1.5 size-7 max-md:size-11 grid place-items-center shrink-0", off ? "" : "md:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-60")}
                >
                  {off ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {sel && (
        <div className="st-in shrink-0 border-t border-studio-line px-5 pt-3 pb-4 max-h-[45%] overflow-y-auto">
          <KV
            className="border-t-0"
            rows={
              [
                ...(sel.number ? [["Part number", sel.number]] : []),
                ...(sel.children.length ? [["Parts", fmtInt(leaves(sel).length)]] : sel.volume != null ? [["Volume", `${fmtNum(sel.volume, 5)} mm³`]] : []),
                ...(sel.size ? [["Size", `${sel.size.map((v) => fmtFixed(v, v >= 100 ? 1 : 2)).join(" × ")} mm`]] : []),
                ...(sel.faces > 0 ? [["B-rep faces", fmtInt(sel.faces)]] : []),
                ...(sel.triangles != null ? [["Triangles", fmtInt(sel.triangles)]] : []),
              ] as [string, string][]
            }
          />
        </div>
      )}
    </div>
  );
}
