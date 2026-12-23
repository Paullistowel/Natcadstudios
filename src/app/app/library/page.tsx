import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth/session";
import { visibleProjectsWhere } from "@/lib/auth/permissions";
import { modelsVisibleWhere } from "@/lib/models/access";
import { FORMATS, VISIBILITY, fmtDate } from "@/lib/models/types";
import { DISCIPLINES, INDUSTRIES, OWNERSHIP, industryName } from "@/lib/taxonomy";
import { act, Body, Empty, FilterField, PageHeader, recordLink, Tag, tbl, type TagTone } from "@/components/app/ui";
import { FilterBar } from "@/components/app/filter-bar";
import { EmptyState } from "@/components/app/ui/empty-state";
import { Sheet } from "@/components/app/ui/dialog";
import { Input, Select } from "@/components/ui/field";
import { DemoLabel, StatusBadge } from "@/components/ui/status";
import { LibraryNav } from "@/components/library/subnav";
import { ModelUpload, type UploadProject } from "@/components/library/upload";

export const metadata = { title: "Library" };
export const dynamic = "force-dynamic";

const opt = (max = 120) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .catch(undefined)
    .transform((v) => (v ? v : undefined));

const filterSchema = z.object({
  q: opt(100),
  industry: opt(),
  discipline: opt(),
  componentType: opt(80),
  format: z.enum(FORMATS).optional().catch(undefined),
  project: opt(64),
  ownership: z.enum(Object.keys(OWNERSHIP) as [keyof typeof OWNERSHIP, ...(keyof typeof OWNERSHIP)[]]).optional().catch(undefined),
  visibility: z.enum(["PRIVATE", "PROJECT", "PUBLIC"]).optional().catch(undefined),
});

const VIS_TONE: Record<string, TagTone> = { PRIVATE: "neutral", PROJECT: "cyan", PUBLIC: "warn" };
const VIS_SHORT: Record<string, string> = { PRIVATE: "Private", PROJECT: "Project", PUBLIC: "Public" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function LibraryPage({ searchParams }: { searchParams: SP }) {
  const user = await requireUserPage();
  const raw = await searchParams;
  const f = filterSchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])));

  // Authorisation lives in the query: modelsVisibleWhere mirrors canViewModel.
  const visible = modelsVisibleWhere(user);
  const and: Prisma.ModelWhereInput[] = [visible];
  if (f.q) {
    and.push({
      OR: [
        { name: { contains: f.q, mode: "insensitive" } },
        { description: { contains: f.q, mode: "insensitive" } },
        { componentType: { contains: f.q, mode: "insensitive" } },
        { slug: { contains: f.q.toLowerCase() } },
        { tags: { has: f.q.toLowerCase() } },
      ],
    });
  }
  if (f.industry) and.push({ industry: f.industry });
  if (f.discipline) and.push({ discipline: f.discipline });
  if (f.componentType) and.push({ componentType: f.componentType });
  if (f.ownership) and.push({ ownership: f.ownership });
  if (f.visibility) and.push({ visibility: f.visibility });
  if (f.format) and.push({ revisions: { some: { sourceFormat: f.format } } });
  if (f.project) and.push({ projectId: f.project === "none" ? null : f.project });

  const canCreate = user.role === "ADMIN" || user.role === "ENGINEER";

  const [models, filterProjects, componentTypes, uploadProjects] = await Promise.all([
    db.model.findMany({
      where: { AND: and },
      orderBy: { updatedAt: "desc" },
      take: 300,
      include: {
        revisions: { orderBy: { revision: "desc" }, take: 1, select: { revision: true, status: true, sourceFormat: true } },
        project: { select: { id: true, code: true } },
      },
    }),
    db.project.findMany({ where: visibleProjectsWhere(user), select: { id: true, code: true, name: true }, orderBy: { code: "asc" } }),
    db.model.findMany({ where: { AND: [visible, { componentType: { not: null } }] }, distinct: ["componentType"], select: { componentType: true }, orderBy: { componentType: "asc" } }),
    // Projects where the user has project edit access (mirrors getProjectAccess().canEdit).
    canCreate
      ? db.project.findMany({
          where: user.role === "ADMIN" ? {} : { members: { some: { userId: user.id, role: { in: ["LEAD", "ENGINEER"] } } } },
          select: { id: true, code: true, name: true },
          orderBy: { code: "asc" },
        })
      : Promise.resolve([] as UploadProject[]),
  ]);

  const filtered = Boolean(f.q || f.industry || f.discipline || f.componentType || f.format || f.project || f.ownership || f.visibility);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Workspace", href: "/app" }, { label: "Library" }]}
        title="Models"
        count={models.length}
        actions={
          canCreate ? (
            <Sheet wide trigger="Upload model" variant="action" title="Upload model">
              <ModelUpload projects={uploadProjects} allowLibrary isAdmin={user.role === "ADMIN"} />
            </Sheet>
          ) : undefined
        }
      >
        <LibraryNav active="models" />
      </PageHeader>
      <Body className="space-y-8">
        <FilterBar clearHref="/app/library" active={filtered} label="Filter models">
          <FilterField label="Search" className="col-span-2 md:w-60"><Input tone="studio" name="q" defaultValue={f.q} placeholder="Name, description or tag" /></FilterField>
          <FilterField label="Industry" className="md:w-44">
            <Select tone="studio" name="industry" defaultValue={f.industry ?? ""}>
              <option value="">All</option>
              {INDUSTRIES.map((i) => <option key={i.slug} value={i.slug}>{i.name}</option>)}
            </Select>
          </FilterField>
          <FilterField label="Discipline" className="md:w-40">
            <Select tone="studio" name="discipline" defaultValue={f.discipline ?? ""}>
              <option value="">All</option>
              {DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
          </FilterField>
          <FilterField label="Component" className="md:w-36">
            <Select tone="studio" name="componentType" defaultValue={f.componentType ?? ""}>
              <option value="">All</option>
              {componentTypes.map((c) => <option key={c.componentType!} value={c.componentType!}>{c.componentType}</option>)}
            </Select>
          </FilterField>
          <FilterField label="Format" className="md:w-24">
            <Select tone="studio" name="format" defaultValue={f.format ?? ""}>
              <option value="">Any</option>
              {FORMATS.map((x) => <option key={x} value={x}>{x}</option>)}
            </Select>
          </FilterField>
          <FilterField label="Project" className="md:w-32">
            <Select tone="studio" name="project" defaultValue={f.project ?? ""}>
              <option value="">All</option>
              {user.role !== "CLIENT" && <option value="none">Library only</option>}
              {filterProjects.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
            </Select>
          </FilterField>
          <FilterField label="Ownership" className="md:w-40">
            <Select tone="studio" name="ownership" defaultValue={f.ownership ?? ""}>
              <option value="">Any</option>
              {Object.entries(OWNERSHIP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </FilterField>
          <FilterField label="Visibility" className="md:w-28">
            <Select tone="studio" name="visibility" defaultValue={f.visibility ?? ""}>
              <option value="">Any</option>
              {Object.keys(VISIBILITY).map((k) => <option key={k} value={k}>{VIS_SHORT[k]}</option>)}
            </Select>
          </FilterField>
        </FilterBar>

        {models.length === 0 ? (
          filtered ? <Empty>No models match these filters.</Empty> : <EmptyState image="gearset-macro" title="No models yet">{canCreate ? "Upload STEP, IGES, BREP, STL, OBJ or glTF." : "Models appear once they are released to your project."}</EmptyState>
        ) : (
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>Model</th>
                  <th className={tbl.th}>Revision</th>
                  <th className={tbl.th}>Status</th>
                  <th className={tbl.th}>Ownership</th>
                  <th className={tbl.th}>Visibility</th>
                  <th className={tbl.th}>Project</th>
                  <th className={tbl.th}>Updated</th>
                  <th className={tbl.th}><span className="sr-only">Studio</span></th>
                </tr>
              </thead>
              <tbody>
                {models.map((m) => {
                  const latest = m.revisions[0];
                  const sub = [m.componentType, m.industry ? industryName(m.industry) : null].filter(Boolean).join(", ");
                  return (
                    <tr key={m.id}>
                      <td className={tbl.td}>
                        <Link href={`/app/library/${m.id}`} className={recordLink}>{m.name}</Link>
                        {sub && <span className="mt-0.5 block text-[12.5px] text-studio-mute">{sub}</span>}
                      </td>
                      <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Revision">{latest ? `R${latest.revision} ${latest.sourceFormat}` : "None"}</td>
                      <td className={tbl.td} data-label="Status">{latest ? <StatusBadge status={latest.status} /> : "—"}</td>
                      <td className={tbl.td} data-label="Ownership">{m.ownership === "SYNTHETIC_DEMO" ? <DemoLabel /> : OWNERSHIP[m.ownership as keyof typeof OWNERSHIP] ?? m.ownership}</td>
                      <td className={tbl.td} data-label="Visibility"><Tag tone={VIS_TONE[m.visibility] ?? "neutral"} title={VISIBILITY[m.visibility as keyof typeof VISIBILITY]}>{VIS_SHORT[m.visibility] ?? m.visibility}</Tag></td>
                      <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Project">{m.project?.code ?? "Library"}</td>
                      <td className={`${tbl.td} whitespace-nowrap`} data-label="Updated">{fmtDate(m.updatedAt)}</td>
                      <td className={`${tbl.td} md:text-right`}><Link href={`/studio/${m.slug}`} aria-label={`Open ${m.name} in the Studio`} className={act}>Studio</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Body>
    </>
  );
}
