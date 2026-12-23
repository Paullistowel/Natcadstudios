"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Trash2, X } from "lucide-react";
import { OWNERSHIP } from "@/lib/taxonomy";
import type { ModelDTO, RevisionDTO } from "@/lib/models/dto";
import { fmtBboxSize, fmtDate, fmtFixed, fmtInt, fmtNum } from "@/lib/models/types";
import { DemoLabel, StatusBadge } from "@/components/ui/status";
import { Explain, KV, More, PanelSection, Segmented, Toggle, btn, studioInput } from "../ui";
import { useToast } from "@/components/app/ui/toast";
import type { LoadedModelInfo, Measurement, PickedPoint, SavedCamera, Tool, ViewerApi } from "../viewer/types";

const f3 = (v: number) => v.toFixed(3);

export function MeasurePanel({
  tool,
  setTool,
  measurements,
  pending,
  onClear,
  onRemove,
  snap,
  setSnap,
}: {
  tool: Tool;
  setTool: (t: Tool) => void;
  measurements: Measurement[];
  pending: PickedPoint[];
  onClear: () => void;
  onRemove: (id: string) => void;
  snap: boolean;
  setSnap: (v: boolean) => void;
}) {
  const active = tool === "measure-distance" || tool === "measure-angle";
  return (
    <PanelSection title="Measurements" aside={measurements.length ? `${measurements.length}` : undefined}>
      <div className="space-y-2.5">
        <Segmented<Tool>
          label="Measurement tool"
          value={active ? tool : "select"}
          onChange={setTool}
          options={[
            { value: "select", label: "Off" },
            { value: "measure-distance", label: "Distance" },
            { value: "measure-angle", label: "Angle" },
          ]}
        />
        <Toggle label="Snap to nearest vertex" checked={snap} onChange={setSnap} />
        {active && (
          <p className="text-[12px] text-studio-mute" aria-live="polite">
            {tool === "measure-distance" ? `Click two points (${pending.length}/2)` : `Click three points, vertex second (${pending.length}/3)`}
          </p>
        )}
        {measurements.length > 0 && (
          <ol className="divide-y divide-studio-line border-y border-studio-line">
            {measurements.map((m, i) => (
              <li key={m.id} className="py-1.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-[13px] text-studio-text">
                    <span className="text-studio-mute">M{i + 1}</span> {m.kind === "distance" ? `${f3(m.value)} mm` : `${m.value.toFixed(2)}°`}
                  </p>
                  {m.kind === "distance" && (
                    <p className="font-mono text-[12px] text-studio-mute">
                      Δx {f3(m.delta[0])} · Δy {f3(m.delta[1])} · Δz {f3(m.delta[2])}
                    </p>
                  )}
                </div>
                <button type="button" aria-label={`Remove measurement ${i + 1}`} onClick={() => onRemove(m.id)} className="size-8 max-md:size-11 -my-1 grid place-items-center text-studio-mute hover:text-studio-text">
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ol>
        )}
        {measurements.length > 0 && (
          <button type="button" onClick={onClear} className="text-[12.5px] text-studio-mute hover:text-studio-text">Clear all</button>
        )}
        <More summary="Accuracy"><p>Measured in mm on the unexploded source geometry. Curved faces are limited by tessellation.</p></More>
      </div>
    </PanelSection>
  );
}

export function InfoPanel({ model, revision, info }: { model: ModelDTO; revision: RevisionDTO | null; info: LoadedModelInfo | null }) {
  const r = revision;
  return (
    <div>
      <PanelSection title="Model">
        <div className="space-y-2">
          {model.ownership === "SYNTHETIC_DEMO" && <DemoLabel />}
          {model.description && <p className="text-[13px] text-studio-mute leading-relaxed">{model.description}</p>}
          <KV
            rows={[
              ["Ownership", OWNERSHIP[model.ownership as keyof typeof OWNERSHIP] ?? model.ownership],
              ["Visibility", model.visibility.toLowerCase()],
              ["Component", model.componentType ?? "—"],
              ["Discipline", model.discipline ?? "—"],
            ]}
          />
          {(model.licence || model.attribution || model.sourceUrl) && (
            <div className="pt-2 text-[12.5px] text-studio-mute space-y-0.5">
              {model.licence && <p>Licence: <span className="text-studio-text">{model.licence}</span></p>}
              {model.attribution && <p>Attribution: <span className="text-studio-text">{model.attribution}</span></p>}
              {model.sourceUrl && (
                <p>
                  Source: <a href={model.sourceUrl} target="_blank" rel="noreferrer noopener" className="underline underline-offset-[3px] decoration-studio-metal hover:decoration-studio-text break-all">{model.sourceUrl}</a>
                </p>
              )}
            </div>
          )}
        </div>
      </PanelSection>
      {r && (
        <PanelSection title={`Revision R${r.revision}`} aside={<StatusBadge status={r.status} />}>
          <KV
            rows={[
              ["Format", r.sourceFormat],
              ["Units", r.units],
              ["Bounding box", fmtBboxSize(r.bbox, r.units)],
              ["Volume", r.volume != null ? `${fmtNum(r.volume, 5)} mm³` : "—"],
              ["Surface area", r.surfaceArea != null ? `${fmtNum(r.surfaceArea, 5)} mm²` : "—"],
              ["Triangles", fmtInt(r.triangleCount ?? info?.triangles)],
              ["Parts", fmtInt(r.partTree.length || info?.parts.length)],
              ["FEA eligible", r.feaEligible ? "yes (B-rep)" : "no"],
              ["Processed", fmtDate(r.processedAt)],
            ]}
          />
          {r.label && <p className="mt-2 text-[12.5px] text-studio-text">{r.label}</p>}
          {r.changeNote && <p className="mt-1 text-[12.5px] text-studio-mute">{r.changeNote}</p>}
          {r.bbox && (
            <p className="mt-2 font-mono text-[12px] text-studio-mute">
              min [{r.bbox.min.map((v) => fmtFixed(v, 2)).join(", ")}] · max [{r.bbox.max.map((v) => fmtFixed(v, 2)).join(", ")}]
            </p>
          )}
        </PanelSection>
      )}
      {r && r.integrity.length > 0 && (
        <PanelSection title="Automated checks" aside={`${r.integrity.filter((c) => c.status === "PASSED").length}/${r.integrity.length} passed`}>
          <ul className="border-t border-studio-line [&>li]:border-b [&>li]:border-studio-line [&>li]:py-2">
            {r.integrity.map((c, i) => (
              <li key={i} className="text-[12.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-studio-text">{c.name}</span>
                  <StatusBadge status={c.status} />
                </div>
                {c.detail && <p className="text-[12px] text-studio-mute">{c.detail}</p>}
              </li>
            ))}
          </ul>
        </PanelSection>
      )}
    </div>
  );
}

type SavedView = { id: string; name: string; camera: SavedCamera; createdAt: string };

export function SavedViewsPanel({
  revisionId,
  signedIn,
  apiRef,
  onApply,
}: {
  revisionId: string | null;
  signedIn: boolean;
  apiRef: React.MutableRefObject<ViewerApi | null>;
  onApply: (c: SavedCamera) => void;
}) {
  const toast = useToast();
  const [views, setViews] = useState<SavedView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!revisionId || !signedIn) return;
    setError(null);
    const res = await fetch(`/api/revisions/${revisionId}/views`).catch(() => null);
    if (!res?.ok) {
      setError("Saved views could not be loaded.");
      setViews([]);
      return;
    }
    setViews((await res.json()).views);
  }, [revisionId, signedIn]);

  useEffect(() => {
    setViews(null);
    void load();
  }, [load]);

  if (!signedIn)
    return (
      <PanelSection title="Saved views">
        <Explain>
          <Link href="/login" className="underline underline-offset-[3px] decoration-studio-metal hover:decoration-studio-text">Sign in</Link> to save views.
        </Explain>
      </PanelSection>
    );

  async function save() {
    const cam = apiRef.current?.getCamera();
    if (!cam || !revisionId) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/revisions/${revisionId}/views`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() || `View ${(views?.length ?? 0) + 1}`, camera: cam }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const msg = (await res?.json().catch(() => null))?.error ?? "Could not save view.";
      toast.push({ tone: "bad", title: msg });
      return setError(msg);
    }
    toast.push({ tone: "ok", title: "View saved", detail: "Private to you" });
    setName("");
    void load();
  }

  async function remove(id: string) {
    const res = await fetch(`/api/views/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      toast.push({ tone: "bad", title: "Could not delete view." });
      return setError("Could not delete view.");
    }
    toast.push({ tone: "ok", title: "View deleted" });
    setViews((v) => v?.filter((x) => x.id !== id) ?? null);
  }

  return (
    <PanelSection title="Saved views" aside={views ? `${views.length}` : undefined}>
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <input className={studioInput} placeholder="View name" aria-label="View name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <button type="submit" disabled={busy || !revisionId} className={`${btn} shrink-0`}>
          <Bookmark className="size-3.5" aria-hidden /> Save
        </button>
      </form>
      {error && <p role="alert" className="mt-2 text-[12.5px] text-bad">{error}</p>}
      {views === null ? (
        <p className="mt-2 text-[12.5px] text-studio-mute">Loading…</p>
      ) : views.length === 0 ? (
        <p className="mt-2 text-[12.5px] text-studio-mute">None yet.</p>
      ) : (
        <ul className="mt-3 border-t border-studio-line [&>li]:border-b [&>li]:border-studio-line">
          {views.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-2 py-1">
              <button type="button" className="text-[13px] text-studio-text underline-offset-[3px] hover:underline truncate text-left" onClick={() => onApply(v.camera)}>
                {v.name} <span className="font-mono text-[12px] text-studio-mute">{v.camera.projection === "orthographic" ? "orthographic" : "perspective"}</span>
              </button>
              <button type="button" aria-label={`Delete view ${v.name}`} onClick={() => void remove(v.id)} className="size-8 max-md:size-11 grid place-items-center text-studio-mute hover:text-bad">
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </PanelSection>
  );
}
