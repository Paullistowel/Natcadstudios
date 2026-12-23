import { db } from "@/lib/db";
import { requireRolePage } from "@/lib/workspace/guards";
import { ApiButton, ApiForm } from "@/components/app/api-form";
import { Body, Empty, FilterField, fmtDate, PageHeader, Tag, tbl } from "@/components/app/ui";
import { FilterBar } from "@/components/app/filter-bar";
import { Sheet } from "@/components/app/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";

export const metadata = { title: "Users" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ role?: string; q?: string }> }) {
  const admin = await requireRolePage(["ADMIN"]);
  const sp = await searchParams;
  const q = sp.q?.trim().slice(0, 100);
  const users = await db.user.findMany({
    where: {
      ...(sp.role && ["ADMIN", "ENGINEER", "CLIENT"].includes(sp.role) ? { role: sp.role as "ADMIN" } : {}),
      ...(q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }, { organisation: { contains: q, mode: "insensitive" } }] } : {}),
    },
    orderBy: [{ role: "asc" }, { name: "asc" }],
    include: { _count: { select: { memberships: true, sessions: true } } },
  });

  const ROLES = <><option value="ENGINEER">Engineer</option><option value="CLIENT">Client</option><option value="ADMIN">Administrator</option></>;
  const ROLE = { ADMIN: "Administrator", ENGINEER: "Engineer", CLIENT: "Client" };

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Workspace", href: "/app" }, { label: "Users" }]}
        title="Users"
        count={users.length}
        actions={
          <Sheet trigger="Add user" variant="action" title="Add user" description="Creates the account and shows a one-time activation link to pass on.">
            <ApiForm action="/api/admin/users" submitLabel="Create user">
              <Field tone="studio" label="Name" required htmlFor="u-name"><Input tone="studio" id="u-name" name="name" /></Field>
              <Field tone="studio" label="Email" required htmlFor="u-email"><Input tone="studio" id="u-email" name="email" type="email" /></Field>
              <Field tone="studio" label="Role" htmlFor="u-role"><Select tone="studio" id="u-role" name="role" defaultValue="ENGINEER">{ROLES}</Select></Field>
              <Field tone="studio" label="Organisation" htmlFor="u-org"><Input tone="studio" id="u-org" name="organisation" /></Field>
            </ApiForm>
          </Sheet>
        }
      />
      <Body className="space-y-8">
        <FilterBar clearHref="/app/admin/users" active={Boolean(q || sp.role)} label="Filter users">
          <FilterField label="Search" className="col-span-2 md:w-64"><Input tone="studio" name="q" defaultValue={q} placeholder="Name, email or organisation" /></FilterField>
          <FilterField label="Role" className="md:w-40"><Select tone="studio" name="role" defaultValue={sp.role ?? ""}><option value="">All</option>{ROLES}</Select></FilterField>
        </FilterBar>
        {users.length === 0 ? (
          <Empty>No users match these filters.</Empty>
        ) : (
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>User</th>
                  <th className={tbl.th}>Organisation</th>
                  <th className={tbl.th}>Role</th>
                  <th className={tbl.th}>Status</th>
                  <th className={`${tbl.th} text-right`}>Projects</th>
                  <th className={`${tbl.th} text-right`}>Sessions</th>
                  <th className={tbl.th}>Last sign-in</th>
                  <th className={tbl.th}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const self = u.id === admin.id;
                  return (
                    <tr key={u.id}>
                      <td className={tbl.td}><span className="font-medium">{u.name}{self && " (you)"}</span><span className="mt-0.5 block break-all text-[12.5px] text-studio-mute">{u.email}</span></td>
                      <td className={tbl.td} data-label="Organisation" data-blank={!u.organisation || undefined}>{u.organisation ?? "—"}</td>
                      <td className={tbl.td} data-label="Role">{ROLE[u.role]}</td>
                      <td className={tbl.td} data-label="Status">{!u.active ? <Tag tone="bad">Deactivated</Tag> : u.passwordHash ? <Tag tone="ok">Active</Tag> : <Tag tone="warn">Invited</Tag>}</td>
                      <td className={`${tbl.td} tabular-nums md:text-right`} data-label="Projects">{u._count.memberships}</td>
                      <td className={`${tbl.td} tabular-nums md:text-right`} data-label="Sessions">{u._count.sessions}</td>
                      <td className={tbl.td} data-label="Last sign-in">{u.lastLoginAt ? fmtDate(u.lastLoginAt) : "Never"}</td>
                      <td className={`${tbl.td} md:text-right`}>
                        <Sheet trigger="Manage" variant="text" title={u.name} description={u.email} triggerLabel={`Manage ${u.email}`}>
                          <div className="space-y-9">
                            {!self && (
                              <ApiForm action={`/api/admin/users/${u.id}`} method="PATCH" submitLabel="Change role" confirm="Change this user's role? Their sessions will be signed out.">
                                <Field tone="studio" label="Role" htmlFor={`role-${u.id}`}><Select tone="studio" id={`role-${u.id}`} name="role" defaultValue={u.role}>{ROLES}</Select></Field>
                              </ApiForm>
                            )}
                            {u.active && (
                              <div className="border-t border-studio-line pt-5">
                                <p className="mb-3 text-[13.5px] text-studio-mute">One-time link, shown here to pass on.</p>
                                <ApiButton action={`/api/admin/users/${u.id}/invite`} body={{ purpose: u.passwordHash ? "RESET" : "ACTIVATE" }}>{u.passwordHash ? "Create reset link" : "Create activation link"}</ApiButton>
                              </div>
                            )}
                            {!self && (
                              <div className="border-t border-studio-line pt-5">
                                {u.active ? (
                                  <ApiButton action={`/api/admin/users/${u.id}`} method="PATCH" body={{ active: false }} variant="danger" confirm={`Deactivate ${u.email}? All sessions are revoked immediately.`}>Deactivate</ApiButton>
                                ) : (
                                  <ApiButton action={`/api/admin/users/${u.id}`} method="PATCH" body={{ active: true }}>Reactivate</ApiButton>
                                )}
                              </div>
                            )}
                          </div>
                        </Sheet>
                      </td>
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
