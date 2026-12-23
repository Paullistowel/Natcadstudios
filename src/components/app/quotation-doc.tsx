import { formatMoney, readLineItems } from "@/lib/workspace/engineering";
import { LogoMark } from "@/components/ui/logo";
import { fmtDate, QUOTE_TONE, Tag, tbl } from "./ui";

export type QuotationView = {
  version: number;
  status: string;
  currency: string;
  lineItems: unknown;
  totalMinor: number;
  timelineWeeks: number | null;
  scope: string;
  assumptions: string | null;
  exclusions: string | null;
  validUntil: Date | null;
  sentAt: Date | null;
  respondedAt: Date | null;
};

function Clause({ title, children }: { title: string; children: string | null }) {
  if (!children) return null;
  return (
    <div className="grid gap-x-8 gap-y-1 border-t border-studio-line py-3.5 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <h3 className="text-[13.5px] font-medium">{title}</h3>
      <p className="max-w-prose whitespace-pre-line break-words text-[14px] leading-relaxed">{children}</p>
    </div>
  );
}

/**
 * A quotation laid out as the document the client receives. Staff and client see the same sheet; staff-only
 * figures are passed in as `internal` and never exist in the client's data.
 */
export function QuotationDoc({ q, reference, project, client, internal, footer }: { q: QuotationView; reference: string; project: string; client: string; internal?: React.ReactNode; footer?: React.ReactNode }) {
  const terms: [string, string][] = [
    ["Prepared for", client],
    ["Issued", q.sentAt ? fmtDate(q.sentAt) : "Not sent"],
    ["Valid until", q.validUntil ? fmtDate(q.validUntil) : "No expiry set"],
    ["Timeline", q.timelineWeeks ? `${q.timelineWeeks} weeks` : "To be agreed"],
  ];
  return (
    <article aria-label={`Quotation version ${q.version}`}>
      <header className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <h2 className="text-[26px] font-medium leading-none tracking-[-0.04em] sm:text-[32px]">Quotation v{q.version}</h2>
          <p className="mt-2.5 text-[13.5px] text-studio-mute">{project}, <span className="font-mono text-[12.5px]">{reference}</span></p>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <Tag tone={QUOTE_TONE[q.status] ?? "neutral"}>{q.status}</Tag>
          <LogoMark className="size-8 max-sm:hidden" />
        </div>
      </header>
      <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-studio-text pt-3 text-[13.5px] md:grid-cols-4">
        {terms.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[12.5px] text-studio-mute">{k}</dt><dd className="mt-1 break-words">{v}</dd></div>)}
      </dl>
      <div className={`${tbl.wrap} mt-8`}>
        <table className={tbl.table}>
          <thead>
            <tr>
              <th className={tbl.th}>Item</th>
              <th className={`${tbl.th} text-right`}>Quantity</th>
              <th className={`${tbl.th} text-right`}>Unit price</th>
              <th className={`${tbl.th} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {readLineItems(q.lineItems).map((l, i) => (
              <tr key={i}>
                <td className={`${tbl.td} min-w-40`}>{l.description}</td>
                <td className={`${tbl.td} ${tbl.num}`}>{l.quantity}</td>
                <td className={`${tbl.td} ${tbl.num}`}>{formatMoney(l.unitPriceMinor, q.currency)}</td>
                <td className={`${tbl.td} ${tbl.num}`}>{formatMoney(Math.round(l.quantity * l.unitPriceMinor), q.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="flex items-baseline justify-between gap-6 py-5">
        <span className="text-[13.5px] font-medium">Total</span>
        <span className="text-[30px] font-medium leading-none tabular-nums tracking-[-0.04em] sm:text-[38px]">{formatMoney(q.totalMinor, q.currency)}</span>
      </p>
      <Clause title="Scope">{q.scope}</Clause>
      <Clause title="Assumptions">{q.assumptions}</Clause>
      <Clause title="Exclusions">{q.exclusions}</Clause>
      {q.respondedAt && <Clause title="Response">{`${q.status === "ACCEPTED" ? "Accepted" : "Declined"} on ${fmtDate(q.respondedAt, true)}`}</Clause>}
      {internal}
      {footer && <div className="border-t border-studio-line pt-5">{footer}</div>}
    </article>
  );
}
