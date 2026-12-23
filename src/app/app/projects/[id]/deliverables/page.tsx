import { db } from "@/lib/db";
import { projectPage } from "@/lib/workspace/guards";
import { deliverablesWhere } from "@/lib/workspace/visibility";
import { ApiButton, ApiForm } from "@/components/app/api-form";
import { act, Body, Empty, fmtDate, fmtSize, human, Section, Tag, tbl } from "@/components/app/ui";
import { Sheet } from "@/components/app/ui/dialog";
import { Field, fileInputClass, Input, Select, Textarea } from "@/components/ui/field";

export const metadata = { title: "Deliverables" };

export default async function DeliverablesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { access } = await projectPage(id);
  const items = await db.deliverable.findMany({ where: deliverablesWhere(access), orderBy: { createdAt: "desc" } });
  const files = new Map((await db.storedFile.findMany({ where: { id: { in: items.map((d) => d.fileId) } }, select: { id: true, originalName: true, size: true, sha256: true } })).map((f) => [f.id, f]));
  const base = `/api/projects/${id}/deliverables`;

  return (
    <Body>
      <Section
        title="Deliverables"
        aside={
          access.canEdit ? (
            <Sheet trigger="Upload" variant="action" title="Upload deliverable" description="Hidden from the client until released.">
              <ApiForm action={base} submitLabel="Upload deliverable" pendingLabel="Uploading" resetOnSuccess>
                <Field tone="studio" label="Title" required htmlFor="dl-title"><Input tone="studio" id="dl-title" name="title" /></Field>
                <Field tone="studio" label="Type" htmlFor="dl-kind">
                  <Select tone="studio" id="dl-kind" name="kind" defaultValue="FILE">
                    <option value="CAD">CAD</option>
                    <option value="DRAWING">Drawing</option>
                    <option value="REPORT">Report</option>
                    <option value="EXPORT">Export</option>
                    <option value="FILE">File</option>
                  </Select>
                </Field>
                <Field tone="studio" label="Description" htmlFor="dl-desc"><Textarea tone="studio" id="dl-desc" name="description" rows={3} /></Field>
                <Field tone="studio" label="File" required hint="CAD, documents, images or ZIP, up to 500 MB" htmlFor="dl-file"><input id="dl-file" name="file" type="file" required className={fileInputClass} /></Field>
              </ApiForm>
            </Sheet>
          ) : (
            items.length || undefined
          )
        }
      >
        {items.length === 0 ? (
          <Empty>{access.isTeam ? "No deliverables yet." : "Nothing released yet."}</Empty>
        ) : (
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>Deliverable</th>
                  <th className={tbl.th}>Type</th>
                  <th className={tbl.th}>File</th>
                  <th className={tbl.th}>SHA-256</th>
                  <th className={tbl.th}>{access.isTeam ? "Uploaded" : "Released"}</th>
                  {access.isTeam && <th className={tbl.th}>Release status</th>}
                  {access.isTeam && <th className={tbl.th}><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {items.map((d) => {
                  const f = files.get(d.fileId);
                  return (
                    <tr key={d.id}>
                      <td className={tbl.td}>
                        <span className="font-medium">{d.title}</span>
                        {d.description && <span className="mt-0.5 block max-w-md whitespace-pre-line text-[12.5px] text-studio-mute">{d.description}</span>}
                      </td>
                      <td className={tbl.td} data-label="Type">{d.kind === "CAD" ? "CAD" : human(d.kind)}</td>
                      <td className={tbl.td} data-label="File">
                        <a href={`/api/files/${d.fileId}?download=1`} className={`${act} break-all`}>{f?.originalName ?? "Download"}</a>
                        {f && <span className="mt-0.5 block text-[12.5px] text-studio-mute">{fmtSize(f.size)}</span>}
                      </td>
                      <td className={`${tbl.td} font-mono text-[12.5px] text-studio-mute`} data-label="SHA-256">{f ? <span title={f.sha256}>{f.sha256.slice(0, 12)}</span> : "—"}</td>
                      <td className={tbl.td} data-label={access.isTeam ? "Uploaded" : "Released"}>{fmtDate(access.isTeam ? d.createdAt : d.releasedAt)}</td>
                      {access.isTeam && <td className={tbl.td} data-label="Release status">{d.released ? <Tag tone="ok">Released</Tag> : <Tag tone="warn">Unreleased</Tag>}{d.released && <span className="mt-0.5 block text-[12.5px] text-studio-mute">{fmtDate(d.releasedAt)}</span>}</td>}
                      {access.isTeam && (
                        <td className={tbl.td}>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 md:justify-end">
                            {access.canManage &&
                              (d.released ? (
                                <ApiButton variant="text" action={`${base}/${d.id}`} method="PATCH" body={{ released: false }} confirm="Withdraw this deliverable from the client?">Withdraw</ApiButton>
                              ) : (
                                <ApiButton action={`${base}/${d.id}`} method="PATCH" body={{ released: true }} confirm="Release this deliverable to the client? Client contacts are notified by email.">Release</ApiButton>
                              ))}
                            {!d.released && access.canEdit && (
                              <ApiButton variant="text" action={`${base}/${d.id}`} method="DELETE" confirm="Remove this unreleased deliverable?">Remove</ApiButton>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {access.isTeam && !access.canManage && <p className="mt-4 text-[13px] text-studio-mute">Release needs the project lead or an administrator.</p>}
      </Section>
    </Body>
  );
}
