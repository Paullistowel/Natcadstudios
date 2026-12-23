import Link from "next/link";
import { db } from "@/lib/db";
import { ENQUIRY_STATUS_LABEL, industryName } from "@/lib/taxonomy";
import { CLIENT_EVENT_WHERE, CLIENT_QUOTATION_SELECT, CLIENT_QUOTATION_STATUSES } from "@/lib/workspace/visibility";
import { quotationResponseBlocker } from "@/lib/workspace/enquiry-rules";
import { ApiButton, ApiForm } from "./api-form";
import { QuotationDoc } from "./quotation-doc";
import { act, Dl, ENQUIRY_TONE, Facts, fmtDate, PageHeader, Plate, Section, Split, Tag } from "./ui";
import { Timeline } from "./timeline";
import { Field, Textarea } from "@/components/ui/field";

/** Client view of their own enquiry. Only client-visible data is queried (no internal events, no cost estimates). */
export async function ClientEnquiryView({ id }: { id: string }) {
  const e = await db.enquiry.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      reference: true,
      status: true,
      projectName: true,
      organisation: true,
      industry: true,
      discipline: true,
      problem: true,
      description: true,
      deadline: true,
      createdAt: true,
      files: { select: { file: { select: { id: true, originalName: true } } } },
      events: { where: CLIENT_EVENT_WHERE, orderBy: { createdAt: "desc" }, select: { id: true, type: true, fromStatus: true, toStatus: true, body: true, createdAt: true } },
      quotations: { where: { status: { in: [...CLIENT_QUOTATION_STATUSES] } }, orderBy: { version: "desc" }, select: CLIENT_QUOTATION_SELECT },
      project: { select: { id: true, code: true } },
    },
  });
  const open = e.status !== "CONVERTED" && e.status !== "DECLINED";

  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "Enquiries", href: "/app/enquiries" }, { label: e.reference }]} title={e.projectName}>
        <Facts
          className="mt-8"
          items={[
            ["Status", <Tag key="s" tone={ENQUIRY_TONE[e.status]}>{ENQUIRY_STATUS_LABEL[e.status]}</Tag>],
            ["Reference", <span key="r" className="font-mono text-[13px]">{e.reference}</span>],
            ["Submitted", fmtDate(e.createdAt)],
            ["Project", e.project ? <Link key="p" className={`${act} font-mono`} href={`/app/projects/${e.project.id}`}>{e.project.code}</Link> : "Not commissioned"],
          ]}
        />
      </PageHeader>
      <Split
        aside={
          <Plate>
            <h2 className="text-[20px] font-medium leading-tight tracking-[-0.03em]">{open && e.status === "INFO_REQUESTED" ? "Information requested" : "Message the team"}</h2>
            {open ? (
              <ApiForm action={`/api/enquiries/${e.id}/reply`} submitLabel="Send reply" resetOnSuccess className="mt-4">
                {e.status === "INFO_REQUESTED" && <p className="text-[13.5px] text-warn">The team needs more information. See Activity.</p>}
                <Field tone="studio" label="Reply" required htmlFor="reply-msg">
                  <Textarea tone="studio" id="reply-msg" name="message" rows={6} />
                </Field>
              </ApiForm>
            ) : (
              <p className="mt-2 text-[13.5px] text-studio-mute">Enquiry closed.{e.project ? " Use project messages." : ""}</p>
            )}
          </Plate>
        }
      >
        {e.quotations.map((q) => {
          const blocker = q.status === "SENT" ? quotationResponseBlocker(q) : null;
          return (
            <Plate key={q.id}>
              <QuotationDoc
                q={q}
                reference={e.reference}
                project={e.projectName}
                client={e.organisation ?? "Client"}
                footer={
                  q.status === "SENT" ? (
                    blocker ? (
                      <p className="text-[13.5px] text-warn">{blocker}</p>
                    ) : (
                      <div className="flex flex-wrap items-start gap-2">
                        <ApiButton action={`/api/enquiries/${e.id}/quotations/${q.id}/respond`} body={{ decision: "ACCEPTED" }} variant="action" confirm="Accept this quotation? The team then confirms the commission.">
                          Accept quotation
                        </ApiButton>
                        <ApiButton action={`/api/enquiries/${e.id}/quotations/${q.id}/respond`} body={{ decision: "REJECTED" }} confirm="Decline this quotation?">
                          Decline
                        </ApiButton>
                      </div>
                    )
                  ) : q.status === "ACCEPTED" && e.status !== "CONVERTED" ? (
                    <p className="text-[13.5px] text-studio-mute">Accepted. Awaiting team approval.</p>
                  ) : undefined
                }
              />
            </Plate>
          );
        })}
        <Plate className="space-y-12">
          <Section title="Your brief">
            <p className="max-w-[44ch] whitespace-pre-line text-balance pb-4 text-[24px] font-medium leading-[1.2] tracking-[-0.03em]">{e.problem}</p>
            <p className="max-w-prose whitespace-pre-line pb-8 text-[14.5px] leading-relaxed">{e.description}</p>
            <Dl
              items={[
                ["Organisation", e.organisation],
                ["Industry", industryName(e.industry)],
                ["Discipline", e.discipline],
                ["Deadline", e.deadline],
                ["Files", e.files.length ? e.files.map((f) => f.file.originalName).join("\n") : "None supplied"],
              ]}
            />
          </Section>
          <Section title="Activity"><Timeline events={e.events} /></Section>
        </Plate>
      </Split>
    </>
  );
}
