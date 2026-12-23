import { describe, expect, it } from "vitest";
import {
  availableStatusTargets,
  checkStatusChange,
  conversionBlockers,
  deriveDraftRequirements,
  isAllowedTransition,
  quotationResponseBlocker,
} from "@/lib/workspace/enquiry-rules";

describe("enquiry status transitions", () => {
  it("follows ENQUIRY_TRANSITIONS", () => {
    expect(isAllowedTransition("NEW", "UNDER_REVIEW")).toBe(true);
    expect(isAllowedTransition("NEW", "APPROVED")).toBe(false);
    expect(isAllowedTransition("CONVERTED", "UNDER_REVIEW")).toBe(false);
    expect(isAllowedTransition("APPROVED", "CONVERTED")).toBe(true);
  });

  it("rejects transitions not in the table", () => {
    expect(checkStatusChange({ role: "ADMIN", from: "NEW", to: "APPROVED", quotations: [{ status: "ACCEPTED" }] })?.status).toBe(409);
    expect(checkStatusChange({ role: "ADMIN", from: "UNDER_REVIEW", to: "UNDER_REVIEW", quotations: [] })?.status).toBe(409);
  });

  it("makes approve / decline / convert admin-only", () => {
    const q = [{ status: "ACCEPTED" }];
    expect(checkStatusChange({ role: "ENGINEER", from: "AWAITING_APPROVAL", to: "APPROVED", quotations: q })?.status).toBe(403);
    expect(checkStatusChange({ role: "ENGINEER", from: "UNDER_REVIEW", to: "DECLINED", quotations: [] })?.status).toBe(403);
    expect(checkStatusChange({ role: "ADMIN", from: "AWAITING_APPROVAL", to: "APPROVED", quotations: q })).toBeNull();
    expect(checkStatusChange({ role: "ADMIN", from: "UNDER_REVIEW", to: "DECLINED", quotations: [] })).toBeNull();
  });

  it("never lets clients change status", () => {
    expect(checkStatusChange({ role: "CLIENT", from: "NEW", to: "UNDER_REVIEW", quotations: [] })?.status).toBe(404);
  });

  it("does not auto-confirm: approval requires a client-accepted quotation", () => {
    expect(checkStatusChange({ role: "ADMIN", from: "AWAITING_APPROVAL", to: "APPROVED", quotations: [{ status: "SENT" }] })?.status).toBe(409);
  });

  it("awaiting approval requires a sent quotation", () => {
    expect(checkStatusChange({ role: "ADMIN", from: "QUOTATION_SENT", to: "AWAITING_APPROVAL", quotations: [] })?.status).toBe(409);
    expect(checkStatusChange({ role: "ADMIN", from: "QUOTATION_SENT", to: "AWAITING_APPROVAL", quotations: [{ status: "SENT" }] })).toBeNull();
  });

  it("routes side-effecting targets through their dedicated workflow", () => {
    expect(checkStatusChange({ role: "ADMIN", from: "APPROVED", to: "CONVERTED", quotations: [{ status: "ACCEPTED" }] })?.status).toBe(409);
    expect(checkStatusChange({ role: "ADMIN", from: "UNDER_REVIEW", to: "INFO_REQUESTED", quotations: [] })?.status).toBe(409);
    expect(checkStatusChange({ role: "ADMIN", from: "UNDER_REVIEW", to: "INFO_REQUESTED", quotations: [], viaWorkflow: true })).toBeNull();
  });

  it("lists only targets the role may use", () => {
    expect(availableStatusTargets("ENGINEER", "AWAITING_APPROVAL", [{ status: "ACCEPTED" }])).toEqual(["UNDER_REVIEW"]);
    expect(availableStatusTargets("ADMIN", "AWAITING_APPROVAL", [{ status: "ACCEPTED" }]).sort()).toEqual(["APPROVED", "DECLINED", "UNDER_REVIEW"]);
    expect(availableStatusTargets("ADMIN", "CONVERTED", [])).toEqual([]);
  });
});

describe("conversion preconditions", () => {
  const base = { role: "ADMIN" as const, status: "APPROVED", quotations: [{ status: "ACCEPTED" }], hasProject: false, lead: { role: "ENGINEER" as const, active: true } };

  it("passes when approved with an accepted quotation", () => {
    expect(conversionBlockers(base)).toEqual([]);
  });
  it("requires admin", () => {
    expect(conversionBlockers({ ...base, role: "ENGINEER" })).toHaveLength(1);
  });
  it("requires APPROVED status", () => {
    expect(conversionBlockers({ ...base, status: "AWAITING_APPROVAL" }).join()).toMatch(/APPROVED/);
  });
  it("requires an ACCEPTED quotation", () => {
    expect(conversionBlockers({ ...base, quotations: [{ status: "SENT" }, { status: "REJECTED" }] }).join()).toMatch(/ACCEPTED/);
  });
  it("cannot convert twice", () => {
    expect(conversionBlockers({ ...base, hasProject: true }).join()).toMatch(/already/);
  });
  it("lead must be active staff; client email may not be a staff account", () => {
    expect(conversionBlockers({ ...base, lead: { role: "CLIENT", active: true } })).toHaveLength(1);
    expect(conversionBlockers({ ...base, lead: { role: "ENGINEER", active: false } })).toHaveLength(1);
    expect(conversionBlockers({ ...base, lead: null })).toHaveLength(1);
    expect(conversionBlockers({ ...base, existingClient: { role: "ENGINEER" } })).toHaveLength(1);
    expect(conversionBlockers({ ...base, existingClient: { role: "CLIENT" } })).toEqual([]);
  });
});

describe("quotation responses", () => {
  it("only SENT, unexpired quotations can be answered", () => {
    expect(quotationResponseBlocker({ status: "SENT", validUntil: null })).toBeNull();
    expect(quotationResponseBlocker({ status: "DRAFT", validUntil: null })).not.toBeNull();
    expect(quotationResponseBlocker({ status: "ACCEPTED", validUntil: null })).not.toBeNull();
    expect(quotationResponseBlocker({ status: "SENT", validUntil: new Date("2020-01-01") }, new Date("2026-01-01"))).toMatch(/expired/);
  });
});

describe("draft requirements from the brief", () => {
  it("restructures the brief without inventing criteria", () => {
    const d = deriveDraftRequirements({
      problem: "Bracket cracks after 6 months",
      description: "Steel bracket on a sprayer boom",
      simulationWork: "- Static stress under boom load\n- Check deflection at tip",
      materialsConditions: "S355, outdoor, -10 to 40 C",
      deadline: null,
    });
    expect(d[0].title).toMatch(/^Problem:/);
    expect(d.filter((r) => r.title.startsWith("Analysis:"))).toHaveLength(2);
    expect(d.some((r) => r.category === "MATERIAL")).toBe(true);
    expect(d.some((r) => r.title.startsWith("Schedule"))).toBe(false);
    for (const r of d) expect(Object.keys(r).sort()).toEqual(["category", "description", "title"]);
  });
});
