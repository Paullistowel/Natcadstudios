"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { StatusBadge } from "@/components/ui/status";
import { fmtDate, fmtNum } from "@/lib/models/types";
import { Explain, PanelSection } from "../ui";
import type { StudioCheck, StudioTestPlan } from "../data";

const SOURCE_LABEL: Record<string, string> = {
  AUTOMATED: "Automated",
  SOLVER: "Solver-derived",
  PHYSICAL_TEST: "Physical test",
  ENGINEERING_REVIEW: "Engineering review",
};

function NoProject() {
  return (
    <div className="px-5 py-5 space-y-3">
      <Explain>
        Records exist for commissioned projects only.
      </Explain>
      <Link href="/commission" className="inline-flex items-center gap-1 text-[13px] underline underline-offset-[3px] decoration-studio-metal hover:decoration-studio-text">
        Start a project <ArrowUpRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  );
}

export function TestPanel({ plans, projectId, isTeam }: { plans: StudioTestPlan[] | null; projectId: string | null; isTeam: boolean }) {
  if (!plans || !projectId) return <NoProject />;
  return (
    <>
      <div className="px-5 py-4 border-b border-studio-line space-y-2.5">
        <p className="text-[12.5px] text-studio-mute">Read only</p>
        <Link href={`/app/projects/${projectId}/testing`} className="inline-flex items-center gap-1 text-[13px] underline underline-offset-[3px] decoration-studio-metal hover:decoration-studio-text">
          Testing record <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      {plans.length === 0 ? (
        <p className="px-5 py-5 text-[13px] text-studio-mute">No test plans {isTeam ? "yet" : "have been released to you yet"}.</p>
      ) : (
        plans.map((p) => (
          <PanelSection key={p.id} title={p.title} aside={<span className="font-mono text-[12px]">{p.status.replace(/_/g, " ").toLowerCase()}</span>}>
            {p.objective && <p className="text-[12.5px] text-studio-mute mb-2">{p.objective}</p>}
            {isTeam && !p.clientVisible && <p className="text-[12.5px] text-warn mb-2">Internal, not released</p>}
            {p.cases.length === 0 ? (
              <p className="text-[12.5px] text-studio-mute">No test cases.</p>
            ) : (
              <ul className="space-y-2">
                {p.cases.map((c) => (
                  <li key={c.id} className="text-[12.5px] border-t border-studio-line pt-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-studio-text">
                        <span className="font-mono text-studio-mute">{c.code}</span> {c.title}
                      </span>
                      <StatusBadge status={c.latest?.result ?? "NOT_EVALUATED"} />
                    </div>
                    <p className="text-[12px] text-studio-mute mt-0.5">Acceptance: {c.acceptanceCriteria}</p>
                    <p className="text-[12px] text-studio-mute">
                      {c.requirement && <>Req {c.requirement} · </>}
                      {c.latest ? (
                        <>
                          Measured {fmtNum(c.latest.measuredValue)} {c.latest.unit ?? ""} · {fmtDate(c.latest.performedAt)} · {c.recordCount} record{c.recordCount === 1 ? "" : "s"}
                        </>
                      ) : (
                        "No records yet"
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </PanelSection>
        ))
      )}
    </>
  );
}

export function ValidatePanel({ checks, projectId, isTeam }: { checks: StudioCheck[] | null; projectId: string | null; isTeam: boolean }) {
  if (!checks || !projectId) return <NoProject />;
  const related = checks.filter((c) => c.related);
  const other = checks.filter((c) => !c.related);
  const list = (cs: StudioCheck[]) => (
    <ul className="space-y-2">
      {cs.map((c) => (
        <li key={c.id} className="text-[12.5px] border-t border-studio-line pt-2">
          <div className="flex items-start justify-between gap-2">
            <span className="text-studio-text">{c.name}</span>
            <StatusBadge status={c.status} />
          </div>
          <p className="text-[12px] text-studio-mute mt-0.5">
            {c.category.replace(/_/g, " ").toLowerCase()} · {SOURCE_LABEL[c.source] ?? c.source}
            {c.requirement && <> · Req {c.requirement}</>}
          </p>
          {(c.measuredValue != null || c.threshold != null) && (
            <p className="font-mono text-[12px] text-studio-text">
              {fmtNum(c.measuredValue)} {c.comparator ?? ""} {fmtNum(c.threshold)} {c.unit ?? ""}
            </p>
          )}
          {c.evidence && <p className="text-[12px] text-studio-mute">{c.evidence}</p>}
          {isTeam && !c.clientVisible && <p className="text-[12.5px] text-warn mt-0.5">Internal</p>}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <div className="px-5 py-4 border-b border-studio-line space-y-2.5">
        <p className="text-[12.5px] text-studio-mute">Read only. Simulation alone is not safety certification.</p>
        <Link href={`/app/projects/${projectId}/validation`} className="inline-flex items-center gap-1 text-[13px] underline underline-offset-[3px] decoration-studio-metal hover:decoration-studio-text">
          Validation record <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      <PanelSection title="Linked to this model" aside={`${related.length}`}>
        {related.length ? list(related) : <p className="text-[12.5px] text-studio-mute">None.</p>}
      </PanelSection>
      <PanelSection title="Other project checks" aside={`${other.length}`}>
        {other.length ? list(other) : <p className="text-[12.5px] text-studio-mute">None.</p>}
      </PanelSection>
    </>
  );
}
