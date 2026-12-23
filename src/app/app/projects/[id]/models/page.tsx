import Link from "next/link";
import { db } from "@/lib/db";
import { projectPage } from "@/lib/workspace/guards";
import { projectModelsWhere } from "@/lib/models/access";
import { fmtBboxSize, fmtDate, fmtInt, parseBbox } from "@/lib/models/types";
import { OWNERSHIP } from "@/lib/taxonomy";
import { act, Body, Empty, recordLink, Section, Tag, tbl } from "@/components/app/ui";
import { Sheet } from "@/components/app/ui/dialog";
import { DemoLabel, StatusBadge } from "@/components/ui/status";
import { ModelUpload } from "@/components/library/upload";

export const metadata = { title: "CAD & models" };
export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export default async function ProjectModelsTab({ params }: { params: Params }) {
  const { id } = await params;
  const { user, access } = await projectPage(id);

  const [models, project] = await Promise.all([
    db.model.findMany({
      where: projectModelsWhere(access, id),
      orderBy: { updatedAt: "desc" },
      include: {
        revisions: {
          orderBy: { revision: "desc" },
          select: { id: true, revision: true, label: true, changeNote: true, status: true, sourceFormat: true, bbox: true, units: true, triangleCount: true, feaEligible: true, createdAt: true },
        },
      },
    }),
    access.canEdit ? db.project.findUnique({ where: { id }, select: { id: true, code: true, name: true } }) : Promise.resolve(null),
  ]);

  return (
    <Body>
      <Section
        title="Models"
        aside={
          access.canEdit && project ? (
            <Sheet wide trigger="Upload model" variant="action" title="Upload model" description="Private until you set Project visibility.">
              <ModelUpload projects={[project]} allowLibrary={false} defaultProjectId={project.id} lockProject isAdmin={user.role === "ADMIN"} />
            </Sheet>
          ) : (
            models.length || undefined
          )
        }
      >
        {models.length === 0 ? (
          <Empty>{access.isTeam ? "No models yet." : "Nothing released yet."}</Empty>
        ) : (
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>Model</th>
                  <th className={tbl.th}>Revision</th>
                  <th className={tbl.th}>Status</th>
                  <th className={tbl.th}>Size</th>
                  <th className={`${tbl.th} text-right`}>Triangles</th>
                  <th className={tbl.th}>FEA</th>
                  <th className={tbl.th}>Uploaded</th>
                  <th className={tbl.th}><span className="sr-only">Studio</span></th>
                </tr>
              </thead>
              <tbody>
                {models.flatMap((m) => {
                  const studio = `/studio/${encodeURIComponent(m.slug)}`;
                  const name = (
                    <>
                      <Link href={`/app/library/${m.id}`} className={recordLink}>{m.name}</Link>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12.5px] text-studio-mute">
                        {m.ownership === "SYNTHETIC_DEMO" ? <DemoLabel /> : OWNERSHIP[m.ownership as keyof typeof OWNERSHIP] ?? m.ownership}
                        {access.isTeam && <Tag tone={m.visibility === "PRIVATE" ? "neutral" : m.visibility === "PROJECT" ? "cyan" : "warn"}>{m.visibility}</Tag>}
                      </span>
                    </>
                  );
                  if (m.revisions.length === 0) return [<tr key={m.id}><td className={tbl.td} colSpan={8}>{name}<span className="mt-1 block text-studio-mute">No revisions</span></td></tr>];
                  return m.revisions.map((r, i) => (
                    <tr key={r.id}>
                      <td className={tbl.td}>{i === 0 ? name : <span className="text-studio-mute md:sr-only">{m.name}</span>}</td>
                      <td className={tbl.td} data-label="Revision"><span className="font-mono text-[12.5px]">R{r.revision} {r.sourceFormat}</span>{(r.label || r.changeNote) && <span className="mt-0.5 block text-[12.5px] text-studio-mute">{r.label ?? r.changeNote}</span>}</td>
                      <td className={tbl.td} data-label="Status"><StatusBadge status={r.status} /></td>
                      <td className={`${tbl.td} font-mono text-[12.5px] md:whitespace-nowrap`} data-label="Size">{fmtBboxSize(parseBbox(r.bbox), r.units)}</td>
                      <td className={`${tbl.td} ${tbl.num} max-md:text-left!`} data-label="Triangles">{fmtInt(r.triangleCount)}</td>
                      <td className={tbl.td} data-label="FEA">{r.status === "READY" ? r.feaEligible ? <Tag tone="ok">Eligible</Tag> : <Tag>No</Tag> : "—"}</td>
                      <td className={tbl.td} data-label="Uploaded">{fmtDate(r.createdAt)}</td>
                      <td className={`${tbl.td} md:text-right`}><Link href={`${studio}?rev=${r.revision}`} aria-label={`Open ${m.name} revision ${r.revision} in the Studio`} className={act}>Studio</Link></td>
                    </tr>
                  ));
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </Body>
  );
}
