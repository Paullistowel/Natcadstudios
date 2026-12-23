import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser, requireUserPage } from "@/lib/auth/session";
import { getProjectAccess, requireProjectAccess } from "@/lib/auth/permissions";
import { HttpError } from "@/lib/http";
import { PROJECT_STATUS_LABEL } from "@/lib/taxonomy";
import { fmtDate, PROJECT_TONE, Tag } from "@/components/app/ui";
import { ProjectHeader } from "@/components/app/project-header";
import type { Backdrop } from "@/components/app/hero";
import { checksWhere } from "@/lib/workspace/visibility";
import { modelsFor } from "@/content/models";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The title is part of the response even when the page is a 404, so it needs the same access check.
  const user = await getCurrentUser();
  if (!user || !(await getProjectAccess(user, id))) return { title: "Project" };
  const p = await db.project.findUnique({ where: { id }, select: { code: true } });
  return { title: p?.code ?? "Project" };
}

const DAY = 86400_000;

/** A render from the owner's own models: same industry where there is one, otherwise the gear stage. Fixed per project. */
function backdropFor(industry: string, code: string): Backdrop {
  const n = [...code].reduce((t, c) => t + c.charCodeAt(0), 0);
  const list = modelsFor({ industry, kind: "subassembly" }).filter((m) => m.renders.macro);
  return list.length ? { model: list[n % list.length].slug } : { still: (["gearset-top", "gearset-low", "gearset-macro"] as const)[n % 3] };
}

/** Project shell. Access is enforced here and again by every page / API (404 for non-members). */
export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUserPage();
  let access;
  try {
    access = await requireProjectAccess(user, id, "view");
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
  const [p, milestones, checks] = await Promise.all([
    db.project.findUnique({ where: { id }, select: { id: true, code: true, name: true, status: true, dueDate: true, industry: true } }),
    db.milestone.groupBy({ by: ["status"], where: { projectId: id }, _count: true }),
    // Clients only count the checks they can see.
    db.validationCheck.groupBy({ by: ["status"], where: checksWhere(access), _count: true }),
  ]);
  if (!p) notFound();
  const sum = (g: { status: string; _count: number }[], s?: string) => g.reduce((n, x) => n + (!s || x.status === s ? x._count : 0), 0);
  const days = p.dueDate ? Math.ceil((p.dueDate.getTime() - Date.now()) / DAY) : null;
  const open = !["DELIVERED", "CLOSED"].includes(p.status);
  const failed = sum(checks, "FAILED");
  const total = sum(milestones);

  return (
    <>
      <ProjectHeader
        project={{ id: p.id, code: p.code, name: p.name }}
        backdrop={backdropFor(p.industry, p.code)}
        meta={<><Tag tone={PROJECT_TONE[p.status]} className="text-white">{PROJECT_STATUS_LABEL[p.status]}</Tag><span>{p.dueDate ? `Due ${fmtDate(p.dueDate)}` : "No due date"}</span></>}
        figures={[
          { label: "Milestones complete", value: `${sum(milestones, "COMPLETE")}/${total}` },
          { label: "Checks passed", value: `${sum(checks, "PASSED")}/${sum(checks)}` },
          { label: "Checks failed", value: failed, tone: failed ? "bad" : undefined },
          days === null || !open
            ? { label: "Due", value: days === null ? "Not set" : "Closed" }
            : days < 0
              ? { label: "Overdue", value: -days, note: days === -1 ? "day" : "days", tone: "bad" }
              : { label: "Time remaining", value: days, note: days === 1 ? "day" : "days" },
        ]}
      />
      {children}
    </>
  );
}
