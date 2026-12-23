"use client";

import type { RevisionDTO } from "@/lib/models/dto";
import { fmtDate, fmtFixed, fmtInt, fmtNum, pctDelta } from "@/lib/models/types";
import { StatusBadge } from "@/components/ui/status";
import { Explain, KV, More, PanelSection, Segmented, studioInput } from "../ui";
import type { ViewerLoadState } from "../viewer/viewer";

export type CompareState = { revisionId: string; mode: "overlay" | "side" } | null;

export function DesignPanel({
  revision,
  revisions,
  compare,
  setCompare,
  compareLoad,
  onSelectPart,
  page,
}: {
  revision: RevisionDTO | null;
  revisions: RevisionDTO[];
  compare: CompareState;
  setCompare: (c: CompareState) => void;
  compareLoad: ViewerLoadState;
  onSelectPart: (id: string) => void;
  page: "geometry" | "revisions" | "scope";
}) {
  const r = revision;
  const other = compare ? revisions.find((x) => x.id === compare.revisionId) ?? null : null;
  const candidates = revisions.filter((x) => x.id !== r?.id && x.status === "READY" && x.viewerFileId);
  const parts = r?.partTree ?? [];
  const listed = parts.slice(0, 40);
  return (
    <>
      {page === "geometry" && <PanelSection title="Measured from source">
        {!r ? (
          <p className="text-[13px] text-studio-mute">No revision selected.</p>
        ) : (
          <div className="space-y-3">
            <KV
              rows={[
                ["Size X", r.bbox ? `${fmtFixed(r.bbox.size[0], 3)} mm` : "—"],
                ["Size Y", r.bbox ? `${fmtFixed(r.bbox.size[1], 3)} mm` : "—"],
                ["Size Z", r.bbox ? `${fmtFixed(r.bbox.size[2], 3)} mm` : "—"],
                ["Volume", r.volume != null ? `${fmtNum(r.volume, 6)} mm³` : "—"],
                ["Surface area", r.surfaceArea != null ? `${fmtNum(r.surfaceArea, 6)} mm²` : "—"],
                ["B-rep faces", fmtInt(parts.reduce((s, p) => s + (p.faces?.length ?? 0), 0) || null)],
              ]}
            />
            {parts.some((p) => p.volume != null) && parts.length > 1 && (
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="text-left text-[12.5px] text-studio-mute">
                      <th className="font-normal py-1 pr-2">Part</th>
                      <th className="font-normal py-1 pr-2 text-right">Volume mm³</th>
                      <th className="font-normal py-1 text-right">Faces</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listed.map((p) => (
                      <tr key={p.id} className="border-t border-studio-line">
                        <td className="py-1 pr-2">
                          <button type="button" className="text-studio-text underline-offset-[3px] hover:underline text-left" onClick={() => onSelectPart(p.id)}>
                            {p.label}
                          </button>
                        </td>
                        <td className="py-1 pr-2 text-right font-mono text-studio-text">{fmtNum(p.volume ?? null, 5)}</td>
                        <td className="py-1 text-right font-mono text-studio-mute">{p.faces?.length ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parts.length > listed.length && <p className="mt-2 text-[12px] text-studio-mute">{listed.length} of {parts.length}. See Structure for all.</p>}
              </div>
            )}
          </div>
        )}
      </PanelSection>}

      {page === "revisions" && <PanelSection title="Revisions" aside={`${revisions.length}`}>
        <ol className="mb-4 border-t border-studio-line [&>li]:border-b [&>li]:border-studio-line [&>li]:py-2">
          {revisions.map((x) => (
            <li key={x.id} className="flex items-start justify-between gap-2 text-[12.5px]">
              <span className="min-w-0">
                <span className={x.id === r?.id ? "text-studio-text" : "text-studio-text"}>R{x.revision}</span>
                {x.label && <span className="text-studio-mute"> · {x.label}</span>}
                <span className="block text-[12px] text-studio-mute">{x.sourceFormat} · {fmtDate(x.createdAt)}</span>
              </span>
              <StatusBadge status={x.status} />
            </li>
          ))}
        </ol>
        {candidates.length === 0 ? (
          <Explain>Needs a second processed revision.</Explain>
        ) : (
          <div className="space-y-2.5">
            <label className="block text-[12.5px] text-studio-mute" htmlFor="cmp-rev">Compare R{r?.revision} with</label>
            <select
              id="cmp-rev"
              className={studioInput}
              value={compare?.revisionId ?? ""}
              onChange={(e) => setCompare(e.target.value ? { revisionId: e.target.value, mode: compare?.mode ?? "overlay" } : null)}
            >
              <option value="">— none —</option>
              {candidates.map((x) => (
                <option key={x.id} value={x.id}>
                  R{x.revision}
                  {x.label ? ` · ${x.label}` : ""}
                </option>
              ))}
            </select>
            {compare && (
              <Segmented
                label="Comparison layout"
                value={compare.mode}
                onChange={(m) => setCompare({ ...compare, mode: m })}
                options={[
                  { value: "overlay", label: "Overlay" },
                  { value: "side", label: "Side by side" },
                ]}
              />
            )}
            {compare && compareLoad.status === "loading" && <p className="text-[12.5px] text-studio-mute">Loading comparison geometry…</p>}
            {compare && compareLoad.status === "error" && <p className="text-[12.5px] text-bad" role="alert">{compareLoad.message}</p>}
            {other && r && (
              <table className="w-full text-[12.5px] mt-1">
                <caption className="sr-only">Revision deltas</caption>
                <thead>
                  <tr className="text-left text-[12.5px] text-studio-mute">
                    <th className="font-normal py-1">Metric</th>
                    <th className="font-normal py-1 text-right">R{r.revision}</th>
                    <th className="font-normal py-1 text-right">R{other.revision}</th>
                    <th className="font-normal py-1 text-right">Δ R{other.revision}−R{r.revision}</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {(
                    [
                      ["Size X mm", r.bbox?.size[0], other.bbox?.size[0]],
                      ["Size Y mm", r.bbox?.size[1], other.bbox?.size[1]],
                      ["Size Z mm", r.bbox?.size[2], other.bbox?.size[2]],
                      ["Volume mm³", r.volume, other.volume],
                      ["Area mm²", r.surfaceArea, other.surfaceArea],
                      ["Triangles", r.triangleCount, other.triangleCount],
                    ] as [string, number | null | undefined, number | null | undefined][]
                  ).map(([k, a, b]) => (
                    <tr key={k} className="border-t border-studio-line">
                      <td className="py-1 font-sans text-studio-mute">{k}</td>
                      <td className="py-1 text-right text-studio-text">{fmtNum(a ?? null, 5)}</td>
                      <td className="py-1 text-right text-studio-text">{fmtNum(b ?? null, 5)}</td>
                      <td className="py-1 text-right text-studio-text whitespace-nowrap">{pctDelta(a, b)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {compare?.mode === "overlay" && <p className="text-[12px] text-studio-mute">R{r?.revision} solid, R{other?.revision} ghosted.</p>}
            {compare?.mode === "side" && <p className="text-[12px] text-studio-mute">R{other?.revision} on the right. F fits both.</p>}
          </div>
        )}
      </PanelSection>}

      {page === "scope" && <PanelSection title="Inspection, not editing">
        <p className="text-[13px] leading-relaxed text-studio-mute">Engineers model in CAD and upload each change as a revision.</p>
        <More summary="What the engine does" className="mt-2">
          <ul className="space-y-1.5">
            <li>Checks solids, shells and units</li>
            <li>Measures size, volume and area</li>
            <li>Meshes single STEP, IGES or BREP solids for simulation</li>
            <li>Shows STL, OBJ and glTF for viewing and measuring only</li>
          </ul>
        </More>
      </PanelSection>}
    </>
  );
}
