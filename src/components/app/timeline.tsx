import { ENQUIRY_STATUS_LABEL } from "@/lib/taxonomy";
import { Empty, fmtDate, Tag } from "./ui";

const TYPE_LABEL: Record<string, string> = {
  STATUS_CHANGE: "Status",
  INTERNAL_NOTE: "Internal note",
  INFO_REQUEST: "Information requested",
  CLIENT_REPLY: "Client",
  CONSULTATION: "Consultation",
  QUOTATION: "Quotation",
  ASSIGNMENT: "Assignment",
  CONVERSION: "Commissioned",
  EMAIL: "Email",
  SUBMITTED: "Submitted",
};

export type TimelineEvent = {
  id: string;
  type: string;
  fromStatus: string | null;
  toStatus: string | null;
  body: string | null;
  internal?: boolean;
  createdAt: Date;
  actor?: string | null;
};

/** Enquiry record, newest first. `showInternal` is only passed by staff views; client views receive pre-filtered events. */
export function Timeline({ events, showInternal = false }: { events: TimelineEvent[]; showInternal?: boolean }) {
  if (events.length === 0) return <Empty>No activity yet.</Empty>;
  return (
    <ol className="text-[13.5px]">
      {events.map((ev) => (
        <li key={ev.id} className="grid gap-x-6 gap-y-1 border-t border-studio-line py-3 last:border-b sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
          <div className="text-[12.5px] text-studio-mute sm:pt-px">
            {fmtDate(ev.createdAt, true)}
            {ev.actor && <span className="sm:block"><span className="sm:hidden">, </span>{ev.actor}</span>}
          </div>
          <div className="min-w-0">
            <p className="font-medium">
              {ev.type === "STATUS_CHANGE"
                ? `${ev.fromStatus ? `${ENQUIRY_STATUS_LABEL[ev.fromStatus] ?? ev.fromStatus} to ` : ""}${ENQUIRY_STATUS_LABEL[ev.toStatus ?? ""] ?? ev.toStatus}`
                : TYPE_LABEL[ev.type] ?? ev.type}
            </p>
            {ev.body && <p className="mt-0.5 max-w-prose whitespace-pre-line break-words">{ev.body}</p>}
          </div>
          {showInternal && <div>{ev.internal ? <Tag tone="warn">Internal</Tag> : <Tag>Client-visible</Tag>}</div>}
        </li>
      ))}
    </ol>
  );
}
