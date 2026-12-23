"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { formatMoney, quotationTotals } from "@/lib/workspace/engineering";
import { useToast } from "./ui/toast";
import { useSheet } from "./ui/dialog";

type Row = { description: string; quantity: string; unitPrice: string };

export type QuotationInitial = {
  id?: string;
  currency: string;
  lineItems: { description: string; quantity: number; unitPriceMinor: number }[];
  estimatedCostMinor: number | null;
  timelineWeeks: number | null;
  scope: string;
  assumptions: string | null;
  exclusions: string | null;
  validUntil: string | null;
};

const toMinor = (s: string) => Math.round(Number(s || "0") * 100);

/** Staff-only quotation editor. Prices are entered in major units and stored in minor units. */
export function QuotationBuilder({ enquiryId, initial }: { enquiryId: string; initial?: QuotationInitial }) {
  const router = useRouter();
  const toast = useToast();
  const sheet = useSheet();
  const [currency, setCurrency] = useState(initial?.currency ?? "GBP");
  const [rows, setRows] = useState<Row[]>(
    initial?.lineItems.length
      ? initial.lineItems.map((l) => ({ description: l.description, quantity: String(l.quantity), unitPrice: (l.unitPriceMinor / 100).toFixed(2) }))
      : [{ description: "", quantity: "1", unitPrice: "" }],
  );
  const [cost, setCost] = useState(initial?.estimatedCostMinor != null ? (initial.estimatedCostMinor / 100).toFixed(2) : "");
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const items = rows.map((r) => ({ description: r.description.trim(), quantity: Number(r.quantity || "0"), unitPriceMinor: toMinor(r.unitPrice) }));
  const costMinor = cost.trim() === "" ? null : toMinor(cost);
  const totals = useMemo(() => quotationTotals(items, costMinor), [items, costMinor]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const tw = String(fd.get("timelineWeeks") ?? "");
    const body = {
      currency,
      lineItems: items,
      estimatedCostMinor: costMinor,
      timelineWeeks: tw ? Number(tw) : null,
      scope: String(fd.get("scope") ?? ""),
      assumptions: String(fd.get("assumptions") ?? "") || null,
      exclusions: String(fd.get("exclusions") ?? "") || null,
      validUntil: String(fd.get("validUntil") ?? "") || null,
    };
    setPending(true);
    setMsg(null);
    const url = initial?.id ? `/api/enquiries/${enquiryId}/quotations/${initial.id}` : `/api/enquiries/${enquiryId}/quotations`;
    const res = await fetch(url, { method: initial?.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setPending(false);
    const data = res ? await res.json().catch(() => ({})) : { error: "Network error. Please try again." };
    if (!res || !res.ok) {
      const details = Array.isArray(data.details) ? `: ${data.details.map((d: { path: string; message: string }) => d.message).join("; ")}` : "";
      setMsg({ ok: false, text: `${data.error ?? "Failed"}${details}` });
      toast.push({ tone: "bad", title: data.error ?? "Quotation not saved", detail: details ? details.slice(2) : undefined });
      return;
    }
    toast.push({ tone: "ok", title: initial?.id ? "Quotation draft updated" : "Quotation draft saved", detail: data.notice });
    sheet?.close();
    if (!sheet) setMsg({ ok: true, text: data.notice ?? "Saved" });
    router.refresh();
  }

  const set = (i: number, k: keyof Row, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const money = (n: number) => <span className="tabular-nums">{formatMoney(n, currency)}</span>;

  return (
    <form onSubmit={submit} className="flex flex-col gap-8" noValidate>
      <fieldset>
        <legend className="mb-3 text-[15px] font-medium">Line items</legend>
        <ol className="border-t border-studio-text">
          {rows.map((r, i) => (
            <li key={i} className="grid grid-cols-[1fr_1fr_2.75rem] items-end gap-3 border-b border-studio-line py-4 sm:grid-cols-[minmax(0,1fr)_4.5rem_7rem_6.5rem_2.25rem]">
              <Field tone="studio" label="Description" htmlFor={`li-${i}-d`} className="col-span-3 sm:col-span-1">
                <Input tone="studio" id={`li-${i}-d`} value={r.description} onChange={(e) => set(i, "description", e.target.value)} />
              </Field>
              <Field tone="studio" label="Quantity" htmlFor={`li-${i}-q`}>
                <Input tone="studio" id={`li-${i}-q`} inputMode="decimal" value={r.quantity} onChange={(e) => set(i, "quantity", e.target.value)} className="text-right tabular-nums" />
              </Field>
              <Field tone="studio" label={`Unit price`} htmlFor={`li-${i}-p`}>
                <Input tone="studio" id={`li-${i}-p`} inputMode="decimal" value={r.unitPrice} onChange={(e) => set(i, "unitPrice", e.target.value)} placeholder="0.00" className="text-right tabular-nums" />
              </Field>
              <p className="flex h-9 items-center justify-end text-[13.5px] max-sm:order-last max-sm:col-span-3 max-sm:justify-between"><span className="text-studio-mute sm:sr-only">Amount</span>{money(Math.round(Number(r.quantity || 0) * toMinor(r.unitPrice)))}</p>
              <button type="button" className="grid size-9 place-items-center rounded-full text-studio-mute hover:bg-studio-raised hover:text-bad disabled:opacity-30 max-md:size-11" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} disabled={rows.length === 1} aria-label={`Remove line ${i + 1}`}>
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <Button type="button" size="sm" variant="studio-ghost" onClick={() => setRows((rs) => [...rs, { description: "", quantity: "1", unitPrice: "" }])}>
            <Plus className="size-3.5" aria-hidden /> Add line
          </Button>
          <p className="flex items-baseline gap-4"><span className="text-[13.5px]">Total</span><span className="text-[30px] font-medium leading-none tracking-[-0.04em]">{money(totals.totalMinor)}</span></p>
        </div>
      </fieldset>

      <fieldset className="bg-studio-raised p-4">
        <legend className="sr-only">Internal figures</legend>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field tone="studio" label="Internal cost estimate" htmlFor="q-cost" hint="Internal. Never sent to the client.">
            <Input tone="studio" id="q-cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" className="tabular-nums" />
          </Field>
          <div className="text-[13px]">
            <p className="font-medium">Margin</p>
            <p className="mt-1.5 flex h-9 items-center text-[17px] font-medium tabular-nums">
              {totals.marginMinor === null ? <span className="text-[13.5px] font-normal text-studio-mute">Enter a cost estimate</span> : `${formatMoney(totals.marginMinor, currency)}${totals.marginPct !== null ? ` (${totals.marginPct.toFixed(1)}%)` : ""}`}
            </p>
          </div>
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field tone="studio" label="Currency" htmlFor="q-currency">
          <Select tone="studio" id="q-currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option>GBP</option>
            <option>EUR</option>
            <option>USD</option>
          </Select>
        </Field>
        <Field tone="studio" label="Timeline (weeks)" htmlFor="q-weeks">
          <Input tone="studio" id="q-weeks" name="timelineWeeks" type="number" min={1} max={520} defaultValue={initial?.timelineWeeks ?? ""} />
        </Field>
        <Field tone="studio" label="Valid until" htmlFor="q-valid">
          <Input tone="studio" id="q-valid" name="validUntil" type="date" defaultValue={initial?.validUntil?.slice(0, 10) ?? ""} />
        </Field>
      </div>
      <Field tone="studio" label="Scope" required htmlFor="q-scope">
        <Textarea tone="studio" id="q-scope" name="scope" rows={5} defaultValue={initial?.scope ?? ""} />
      </Field>
      <Field tone="studio" label="Assumptions" htmlFor="q-ass">
        <Textarea tone="studio" id="q-ass" name="assumptions" rows={3} defaultValue={initial?.assumptions ?? ""} />
      </Field>
      <Field tone="studio" label="Exclusions" htmlFor="q-exc">
        <Textarea tone="studio" id="q-exc" name="exclusions" rows={3} defaultValue={initial?.exclusions ?? ""} />
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="sm" variant="studio" disabled={pending}>
          {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
          {pending ? "Saving" : initial?.id ? "Save draft" : "Save as draft"}
        </Button>
        {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-[13px] text-ok" : "text-[13px] text-bad"}>{msg.text}</p>}
      </div>
    </form>
  );
}
