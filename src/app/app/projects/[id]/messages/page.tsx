import { db } from "@/lib/db";
import { projectPage } from "@/lib/workspace/guards";
import { messagesWhere } from "@/lib/workspace/visibility";
import { ApiForm } from "@/components/app/api-form";
import { Empty, fmtDate, Plate, Section, Split, Tag } from "@/components/app/ui";
import { Field, Textarea } from "@/components/ui/field";

export const metadata = { title: "Messages" };

export default async function MessagesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { access, user } = await projectPage(id);
  const messages = await db.message.findMany({
    where: messagesWhere(access),
    orderBy: { createdAt: "asc" },
    take: 500,
    select: { id: true, body: true, internal: true, createdAt: true, authorId: true, author: { select: { name: true, role: true } } },
  });

  return (
    <Split
      aside={
        <Plate>
          <Section title="New message">
            {access.canMessage ? (
              <ApiForm action={`/api/projects/${id}/messages`} submitLabel="Send message" pendingLabel="Sending" resetOnSuccess>
                <Field tone="studio" label="Message" hint={access.isTeam ? "Client and team" : "Engineering team"} htmlFor="msg-body">
                  <Textarea tone="studio" id="msg-body" name="body" rows={7} />
                </Field>
                {access.isTeam && <label className="flex min-h-9 items-center gap-3 text-[13.5px]"><input type="checkbox" name="internal" /> Internal. Hidden from the client.</label>}
              </ApiForm>
            ) : (
              <p className="text-[13.5px] text-studio-mute">Your role is read-only.</p>
            )}
          </Section>
        </Plate>
      }
    >
      <Plate>
        <Section title="Correspondence" aside={messages.length || undefined}>
          {messages.length === 0 ? (
            <Empty>No messages yet.</Empty>
          ) : (
            <ol>
              {messages.map((m) => (
                <li key={m.id} className="grid gap-x-6 gap-y-1.5 border-t border-studio-line py-4 last:border-b sm:grid-cols-[13rem_minmax(0,1fr)]">
                  <div className="text-[13.5px]">
                    <p className="font-medium">{m.author?.name ?? "Former user"}{m.authorId === user.id ? " (you)" : ""}</p>
                    <p className="text-[12.5px] text-studio-mute">{m.author?.role === "CLIENT" ? "Client" : "Natcadstudios"}</p>
                    <p className="text-[12.5px] text-studio-mute">{fmtDate(m.createdAt, true)}</p>
                  </div>
                  <div className="min-w-0">
                    {m.internal && <Tag tone="warn" className="mb-1">Internal note</Tag>}
                    <p className="max-w-prose whitespace-pre-line break-words text-[14.5px] leading-relaxed">{m.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </Plate>
    </Split>
  );
}
