import Link from "next/link";
import { db } from "@/lib/db";
import { projectPage } from "@/lib/workspace/guards";
import { updatesWhere } from "@/lib/workspace/visibility";
import { PROJECT_STATUS_LABEL, industryName } from "@/lib/taxonomy";
import { ApiButton, ApiForm } from "@/components/app/api-form";
import { act, Dl, Empty, Facts, fmtDate, human, MILESTONE_TONE, MilestoneTrack, Plate, Section, Split, Tag, tbl, toDateInput } from "@/components/app/ui";
import { Sheet } from "@/components/app/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";

export default async function ProjectOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { access } = await projectPage(id);
  const [project, milestones, members, updates] = await Promise.all([
    db.project.findUniqueOrThrow({ where: { id }, include: { enquiry: access.isTeam ? { select: { id: true, reference: true } } : false } }),
    db.milestone.findMany({ where: { projectId: id }, orderBy: [{ sortOrder: "asc" }, { dueDate: "asc" }] }),
    db.projectMember.findMany({ where: { projectId: id }, include: { user: { select: { id: true, name: true, email: true, role: true, organisation: true } } }, orderBy: { createdAt: "asc" } }),
    db.projectUpdate.findMany({ where: updatesWhere(access), orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const authors = new Map((await db.user.findMany({ where: { id: { in: updates.map((u) => u.authorId).filter(Boolean) as string[] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const candidates = access.canManage
    ? await db.user.findMany({ where: { active: true, id: { notIn: members.map((m) => m.userId) } }, select: { id: true, name: true, role: true, email: true }, orderBy: [{ role: "asc" }, { name: "asc" }] })
    : [];
  const base = `/api/projects/${id}`;

  const now = new Date();
  const lead = members.filter((m) => m.role === "LEAD").map((m) => m.user.name).join(", ");

  return (
    <Split
      aside={
        <Plate className="space-y-9">
          <Section
            title="Team"
            aside={
              access.canManage && (
                <Sheet trigger="Add member" variant="text" title="Add member">
                  <ApiForm action={`${base}/members`} submitLabel="Add member">
                    <Field tone="studio" label="User" htmlFor="mb-user">
                      <Select tone="studio" id="mb-user" name="userId">
                        {candidates.map((u) => <option key={u.id} value={u.id}>{u.name}, {u.role.toLowerCase()} ({u.email})</option>)}
                      </Select>
                    </Field>
                    <Field tone="studio" label="Project role" hint="Client viewer is read-only" htmlFor="mb-role">
                      <Select tone="studio" id="mb-role" name="role" defaultValue="ENGINEER">
                        <option value="LEAD">Lead</option>
                        <option value="ENGINEER">Engineer</option>
                        <option value="CLIENT">Client</option>
                        <option value="CLIENT_VIEWER">Client viewer</option>
                      </Select>
                    </Field>
                  </ApiForm>
                </Sheet>
              )
            }
          >
            <ul className="text-[13.5px]">
              {members.map((m) => (
                <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-t border-studio-line py-2.5 last:border-b">
                  <span className="min-w-0">
                    <span className="block font-medium">{m.user.name}</span>
                    <span className="block truncate text-[12.5px] text-studio-mute">{access.isTeam ? m.user.email : m.user.organisation ?? ""}</span>
                  </span>
                  <span className="flex flex-col items-end">
                    <span>{human(m.role)}</span>
                    {access.canManage && (
                      <ApiButton variant="text" action={`${base}/members/${m.id}`} method="DELETE" confirm={`Remove ${m.user.name} from this project?`} ariaLabel={`Remove ${m.user.name}`}>
                        Remove
                      </ApiButton>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Your access">
            <p className="text-[13.5px] leading-relaxed text-studio-mute">
              {access.role === "ADMIN" ? "Administrator. Full access." : `${human(access.role)}. ${access.canManage ? "Can manage, release and edit" : access.canEdit ? "Can edit engineering content" : access.canMessage ? "Can view released work and message the team" : "Read-only"}.`}
            </p>
          </Section>
        </Plate>
      }
    >
      <Plate className="space-y-12">
        <div className="space-y-6">
          <MilestoneTrack statuses={milestones.map((m) => m.status)} showCount={false} className="[&>div]:h-2.5" />
          <Facts
            items={[
              ["Client", project.clientOrg ?? "Not given"],
              ["Lead", lead || "Not assigned"],
              ["Start", project.startDate ? fmtDate(project.startDate) : "Not set"],
              ["Due", project.dueDate ? fmtDate(project.dueDate) : "Not set"],
            ]}
          />
        </div>

        <Section
          title="Milestones"
          id="milestones"
          aside={
            access.canEdit && (
              <Sheet trigger="Add milestone" title="Add milestone">
                <ApiForm action={`${base}/milestones`} submitLabel="Add milestone" resetOnSuccess>
                  <Field tone="studio" label="Title" required htmlFor="ms-title"><Input tone="studio" id="ms-title" name="title" /></Field>
                  <Field tone="studio" label="Due" htmlFor="ms-due"><Input tone="studio" id="ms-due" name="dueDate" type="date" /></Field>
                </ApiForm>
              </Sheet>
            )
          }
        >
          {milestones.length === 0 ? (
            <Empty>No milestones yet.</Empty>
          ) : (
            <div className={tbl.wrap}>
              <table className={tbl.stack}>
                <thead>
                  <tr>
                    <th className={tbl.th}>Milestone</th>
                    <th className={tbl.th}>Status</th>
                    <th className={tbl.th}>Due</th>
                    <th className={tbl.th}>Completed</th>
                    {access.canEdit && <th className={tbl.th}><span className="sr-only">Actions</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {milestones.map((m) => {
                    const late = m.status !== "COMPLETE" && m.dueDate && m.dueDate < now;
                    return (
                      <tr key={m.id}>
                        <td className={tbl.td}>
                          <span className="font-medium">{m.title}</span>
                          {m.description && <span className="mt-0.5 block text-[12.5px] text-studio-mute">{m.description}</span>}
                        </td>
                        <td className={tbl.td} data-label="Status"><Tag tone={MILESTONE_TONE[m.status] ?? "neutral"}>{m.status}</Tag></td>
                        <td className={tbl.td} data-label="Due" data-blank={!m.dueDate || undefined}>{fmtDate(m.dueDate)}{late && <span className="ml-2 font-medium text-bad">Overdue</span>}</td>
                        <td className={tbl.td} data-label="Completed" data-blank={!m.completedAt || undefined}>{fmtDate(m.completedAt)}</td>
                        {access.canEdit && (
                          <td className={`${tbl.td} md:text-right`}>
                            <Sheet trigger="Edit" variant="text" title="Edit milestone" triggerLabel={`Edit milestone ${m.title}`}>
                              <ApiForm action={`${base}/milestones/${m.id}`} method="PATCH" submitLabel="Save milestone">
                                <Field tone="studio" label="Title" required htmlFor={`mt-${m.id}`}><Input tone="studio" id={`mt-${m.id}`} name="title" defaultValue={m.title} /></Field>
                                <div className="grid gap-4 sm:grid-cols-2">
                                  <Field tone="studio" label="Status" htmlFor={`ms-${m.id}`}>
                                    <Select tone="studio" id={`ms-${m.id}`} name="status" defaultValue={m.status}>
                                      <option value="PENDING">Pending</option>
                                      <option value="IN_PROGRESS">In progress</option>
                                      <option value="COMPLETE">Complete</option>
                                      <option value="BLOCKED">Blocked</option>
                                    </Select>
                                  </Field>
                                  <Field tone="studio" label="Due" htmlFor={`md-${m.id}`}><Input tone="studio" id={`md-${m.id}`} name="dueDate" type="date" defaultValue={toDateInput(m.dueDate)} /></Field>
                                </div>
                              </ApiForm>
                              <div className="mt-10 border-t border-studio-line pt-4">
                                <ApiButton action={`${base}/milestones/${m.id}`} method="DELETE" confirm={`Delete milestone "${m.title}"?`}>Delete milestone</ApiButton>
                              </div>
                            </Sheet>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section
          title="Scope"
          aside={
            access.canManage && (
              <Sheet wide trigger="Edit project" title="Edit project">
                <ApiForm action={base} method="PATCH" submitLabel="Save project">
                  <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                    <Field tone="studio" label="Name" htmlFor="p-name"><Input tone="studio" id="p-name" name="name" defaultValue={project.name} /></Field>
                    <Field tone="studio" label="Status" htmlFor="p-status">
                      <Select tone="studio" id="p-status" name="status" defaultValue={project.status}>
                        {Object.entries(PROJECT_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </Select>
                    </Field>
                    <Field tone="studio" label="Start" htmlFor="p-start"><Input tone="studio" id="p-start" name="startDate" type="date" defaultValue={toDateInput(project.startDate)} /></Field>
                    <Field tone="studio" label="Due" htmlFor="p-due"><Input tone="studio" id="p-due" name="dueDate" type="date" defaultValue={toDateInput(project.dueDate)} /></Field>
                  </div>
                  <Field tone="studio" label="Summary" htmlFor="p-sum"><Textarea tone="studio" id="p-sum" name="summary" rows={3} defaultValue={project.summary ?? ""} /></Field>
                  <Field tone="studio" label="Scope" htmlFor="p-scope"><Textarea tone="studio" id="p-scope" name="scope" rows={7} defaultValue={project.scope ?? ""} /></Field>
                </ApiForm>
              </Sheet>
            )
          }
        >
          <Dl
            items={[
              ["Summary", project.summary],
              ["Scope", project.scope],
              ["Industry", industryName(project.industry)],
              ["Discipline", project.discipline],
              ...(access.isTeam && project.enquiry ? ([["Enquiry", <Link key="e" href={`/app/enquiries/${project.enquiry.id}`} className={`${act} font-mono`}>{project.enquiry.reference}</Link>]] as [string, React.ReactNode][]) : []),
            ]}
          />
        </Section>

        <Section
          title="Updates"
          id="updates"
          aside={
            access.canEdit && (
              <Sheet trigger="Post update" title="Post update">
                <ApiForm action={`${base}/updates`} submitLabel="Post update" resetOnSuccess>
                  <Field tone="studio" label="Title" required htmlFor="up-title"><Input tone="studio" id="up-title" name="title" /></Field>
                  <Field tone="studio" label="Update" required htmlFor="up-body"><Textarea tone="studio" id="up-body" name="body" rows={6} /></Field>
                  <label className="flex min-h-9 items-center gap-3 text-[13.5px]"><input type="checkbox" name="internal" /> Internal. Hidden from the client.</label>
                </ApiForm>
              </Sheet>
            )
          }
        >
          {updates.length === 0 ? (
            <Empty>No updates yet.</Empty>
          ) : (
              <ol className="text-[13.5px]">
                {updates.map((u) => (
                  <li key={u.id} className="grid gap-x-6 gap-y-1 border-t border-studio-line py-3 last:border-b sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
                    <p className="text-[12.5px] text-studio-mute sm:pt-px">{fmtDate(u.createdAt, true)}{u.authorId && <span className="sm:block"><span className="sm:hidden">, </span>{authors.get(u.authorId)}</span>}</p>
                    <div className="min-w-0"><p className="font-medium">{u.title}</p><p className="mt-0.5 max-w-prose whitespace-pre-line break-words">{u.body}</p></div>
                    {access.isTeam && <div>{u.internal ? <Tag tone="warn">Internal</Tag> : <Tag>Client-visible</Tag>}</div>}
                  </li>
                ))}
              </ol>
          )}
        </Section>
      </Plate>
    </Split>
  );
}
