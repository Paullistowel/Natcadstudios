"use client";

import { Dialog } from "@/components/app/ui/dialog";

const ROWS: [string, string][] = [
  ["Drag", "Orbit"], ["Right-drag", "Pan"], ["Wheel", "Zoom"],
  ["F", "Fit"], ["1–7", "Standard views"], ["W", "Wireframe"],
  ["M  A", "Distance, angle"], ["S  E", "Section, explode"],
  ["Z  I  H", "Zoom to, isolate, hide"], ["Esc", "Clear"],
  ["↑ ↓ ← →", "Structure: move, open, close"], ["Enter  Space", "Structure: select, show or hide"],
];

export function ShortcutHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Shortcuts" className="max-w-[26rem]">
      <dl className="max-h-[70dvh] overflow-y-auto text-[13px]">
        {ROWS.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[7.5rem_1fr] border-b border-studio-line last:border-b-0 py-2">
            <dt className="font-mono text-[12.5px]">{k}</dt>
            <dd className="text-studio-mute">{v}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
