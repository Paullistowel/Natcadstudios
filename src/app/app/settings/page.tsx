import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth/session";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password";
import { currentTokenHash, listSessions } from "@/lib/workspace/account";
import { ApiButton, ApiForm } from "@/components/app/api-form";
import { Body, fmtDate, PageHeader, Section, Tag, tbl } from "@/components/app/ui";
import { Field, Input } from "@/components/ui/field";

export const metadata = { title: "Account settings" };
export const dynamic = "force-dynamic";

const ROLE = { ADMIN: "Administrator", ENGINEER: "Engineer", CLIENT: "Client" } as const;

/** One settings group: what it is on the left, the form on the right. */
function Group({ children, note }: { children: React.ReactNode; note: React.ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-12">
      <div className="max-w-sm text-[13.5px] leading-relaxed text-studio-mute lg:col-span-4">{note}</div>
      <div className="min-w-0 lg:col-span-8">{children}</div>
    </div>
  );
}

export default async function SettingsPage() {
  const user = await requireUserPage();
  const [me, sessions] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { name: true, email: true, organisation: true, phone: true } }),
    currentTokenHash().then((h) => listSessions(user.id, h)),
  ]);
  const others = sessions.filter((s) => !s.current).length;

  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "Account settings" }]} title="Account settings" />
      <Body>
        <Section title="Profile" id="profile">
          <Group note={<>{ROLE[user.role]} account. Email and role are managed by an administrator.</>}>
            <ApiForm action="/api/account/profile" method="PATCH" submitLabel="Save profile" className="max-w-2xl">
              <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                <Field tone="studio" label="Name" required htmlFor="me-name">
                  <Input tone="studio" id="me-name" name="name" defaultValue={me.name} maxLength={200} autoComplete="name" required />
                </Field>
                <Field tone="studio" label="Email" htmlFor="me-email">
                  <Input tone="studio" id="me-email" type="email" value={me.email} disabled readOnly />
                </Field>
                <Field tone="studio" label="Organisation" htmlFor="me-org">
                  <Input tone="studio" id="me-org" name="organisation" defaultValue={me.organisation ?? ""} maxLength={200} autoComplete="organization" />
                </Field>
                <Field tone="studio" label="Phone" htmlFor="me-phone">
                  <Input tone="studio" id="me-phone" name="phone" type="tel" defaultValue={me.phone ?? ""} maxLength={40} autoComplete="tel" />
                </Field>
              </div>
            </ApiForm>
          </Group>
        </Section>

        <Section title="Password" id="password">
          <Group note="Signs out your other devices.">
            <ApiForm action="/api/account/password" submitLabel="Change password" resetOnSuccess className="max-w-2xl">
              <input type="email" name="username" value={me.email} autoComplete="username" readOnly hidden />
              <Field tone="studio" label="Current password" required htmlFor="pw-now" className="sm:max-w-[calc(50%-0.5rem)]">
                <Input tone="studio" id="pw-now" name="currentPassword" type="password" autoComplete="current-password" required />
              </Field>
              <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                <Field tone="studio" label="New password" required hint={`At least ${PASSWORD_MIN_LENGTH} characters`} htmlFor="pw-new">
                  <Input tone="studio" id="pw-new" name="newPassword" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required />
                </Field>
                <Field tone="studio" label="Confirm new password" required htmlFor="pw-again">
                  <Input tone="studio" id="pw-again" name="confirmPassword" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required />
                </Field>
              </div>
            </ApiForm>
          </Group>
        </Section>

        <Section
          title="Active sessions"
          id="sessions"
          aside={others > 0 ? <ApiButton action="/api/account/sessions" method="DELETE" confirm={`Sign out ${others} other session${others === 1 ? "" : "s"}?`}>Sign out all others</ApiButton> : undefined}
        >
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>Device</th>
                  <th className={tbl.th}>IP address</th>
                  <th className={tbl.th}>Signed in</th>
                  <th className={tbl.th}>Expires</th>
                  <th className={tbl.th}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className={tbl.td}>
                      <span className="font-medium">{s.device}</span>
                      {s.current && <Tag tone="cyan" className="ml-3">This session</Tag>}
                    </td>
                    <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="IP address">{s.ip ?? "Not recorded"}</td>
                    <td className={tbl.td} data-label="Signed in">{fmtDate(s.createdAt, true)}</td>
                    <td className={tbl.td} data-label="Expires">{fmtDate(s.expiresAt)}</td>
                    <td className={`${tbl.td} md:text-right`} data-blank={s.current || undefined}>
                      {!s.current && <ApiButton variant="text" action={`/api/account/sessions/${s.id}`} method="DELETE" ariaLabel={`Sign out ${s.device}, signed in ${fmtDate(s.createdAt, true)}`}>Sign out</ApiButton>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      </Body>
    </>
  );
}
