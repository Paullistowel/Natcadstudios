"use client";

import { usePathname } from "next/navigation";
import { Hero, type Backdrop, type KeyFigure } from "./hero";
import { ProjectTabs } from "./project-tabs";

/** Project header: full backdrop with key figures on the overview, a compact band on the working tabs. */
export function ProjectHeader({ project, backdrop, figures, meta }: { project: { id: string; code: string; name: string }; backdrop: Backdrop; figures: KeyFigure[]; meta: React.ReactNode }) {
  const overview = usePathname() === `/app/projects/${project.id}`;
  return (
    <Hero
      compact={!overview}
      backdrop={backdrop}
      crumbs={[{ label: "Workspace", href: "/app" }, { label: "Projects", href: "/app/projects" }, { label: project.code }]}
      title={project.name}
      meta={meta}
      figures={overview ? figures : undefined}
    >
      <ProjectTabs projectId={project.id} />
    </Hero>
  );
}
