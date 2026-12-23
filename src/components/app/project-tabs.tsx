"use client";

import { usePathname } from "next/navigation";
import { LinkTabs } from "./ui/tabs";

const TABS = [
  ["", "Overview"],
  ["requirements", "Requirements"],
  ["models", "Models"],
  ["simulation", "Simulation"],
  ["testing", "Testing"],
  ["validation", "Validation"],
  ["results", "Results"],
  ["reports", "Reports"],
  ["deliverables", "Deliverables"],
  ["messages", "Messages"],
] as const;

export function ProjectTabs({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const base = `/app/projects/${projectId}`;
  return (
    <LinkTabs
      label="Project sections"
      className="mt-8 max-lg:-mx-4 max-lg:px-4 sm:max-lg:-mx-6 sm:max-lg:px-6"
      items={TABS.map(([seg, label]) => {
        const href = seg ? `${base}/${seg}` : base;
        const active = seg ? pathname === href || pathname.startsWith(href + "/") : pathname === base;
        return { key: seg || "overview", href, label, active };
      })}
    />
  );
}
