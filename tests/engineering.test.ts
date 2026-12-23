import { describe, expect, it } from "vitest";
import {
  aggregateStatus,
  autoTestResult,
  buildTraceability,
  csvCell,
  memberRoleAllowed,
  milestoneProgress,
  nextCode,
  quotationTotals,
  resolveTestResult,
} from "@/lib/workspace/engineering";

describe("test record auto-result", () => {
  const tc = { comparator: "<=", threshold: 2.5 };
  it("computes PASSED/FAILED from the threshold", () => {
    expect(autoTestResult(tc, 2.4)).toBe("PASSED");
    expect(autoTestResult(tc, 2.5)).toBe("PASSED");
    expect(autoTestResult(tc, 2.51)).toBe("FAILED");
    expect(autoTestResult({ comparator: ">", threshold: 10 }, 10)).toBe("FAILED");
  });
  it("is NOT_EVALUATED without a measurement and null for qualitative cases", () => {
    expect(autoTestResult(tc, null)).toBe("NOT_EVALUATED");
    expect(autoTestResult({ comparator: null, threshold: null }, 3)).toBeNull();
  });
  it("uses the computed result when no override is requested", () => {
    expect(resolveTestResult({ testCase: tc, measured: 3 })).toMatchObject({ ok: true, result: "FAILED", overridden: false });
    expect(resolveTestResult({ testCase: tc, measured: 1, requested: "PASSED" })).toMatchObject({ ok: true, result: "PASSED", overridden: false });
  });
  it("requires a justification to override", () => {
    expect(resolveTestResult({ testCase: tc, measured: 3, requested: "PASSED" })).toMatchObject({ ok: false });
    expect(resolveTestResult({ testCase: tc, measured: 3, requested: "PASSED", overrideNote: "ok" })).toMatchObject({ ok: false });
    expect(resolveTestResult({ testCase: tc, measured: 3, requested: "WARNING", overrideNote: "Gauge drift confirmed; re-test scheduled" })).toMatchObject({
      ok: true,
      result: "WARNING",
      auto: "FAILED",
      overridden: true,
    });
  });
  it("qualitative cases take the engineer's result (default NOT_EVALUATED)", () => {
    expect(resolveTestResult({ testCase: { comparator: null, threshold: null }, measured: null, requested: "PASSED" })).toMatchObject({ ok: true, result: "PASSED" });
    expect(resolveTestResult({ testCase: { comparator: null, threshold: null }, measured: null })).toMatchObject({ ok: true, result: "NOT_EVALUATED" });
  });
});

describe("traceability status aggregation", () => {
  it("FAILED wins", () => expect(aggregateStatus(["PASSED", "FAILED", "WARNING", "NOT_EVALUATED"])).toBe("FAILED"));
  it("then WARNING", () => expect(aggregateStatus(["PASSED", "WARNING", "NOT_EVALUATED"])).toBe("WARNING"));
  it("then NOT_EVALUATED", () => expect(aggregateStatus(["PASSED", "NOT_EVALUATED"])).toBe("NOT_EVALUATED"));
  it("PASSED only if all passed", () => expect(aggregateStatus(["PASSED", "PASSED"])).toBe("PASSED"));
  it("no evidence is a gap, never a pass", () => expect(aggregateStatus([])).toBe("NO_EVIDENCE"));

  it("builds the matrix, groups evidence by source and reports gaps", () => {
    const reqs = [
      { id: "r1", code: "REQ-001", title: "Stress", status: "ACTIVE", priority: "MUST" },
      { id: "r2", code: "REQ-002", title: "Deflection", status: "ACTIVE", priority: "MUST" },
      { id: "r3", code: "REQ-003", title: "Mass", status: "ACTIVE", priority: "SHOULD" },
    ];
    const checks = [
      { id: "c1", name: "VM", requirementId: "r1", source: "SOLVER", status: "PASSED" },
      { id: "c2", name: "Load test", requirementId: "r1", source: "PHYSICAL_TEST", status: "FAILED" },
      { id: "c3", name: "Review", requirementId: "r2", source: "ENGINEERING_REVIEW", status: "PASSED" },
      { id: "c4", name: "Mesh", requirementId: null, source: "AUTOMATED", status: "PASSED" },
    ];
    const cases = [{ id: "t1", code: "TC-001", title: "Tip deflection", requirementId: "r2", hasRecord: false }];
    const m = buildTraceability(reqs, checks, cases);
    const byCode = Object.fromEntries(m.rows.map((r) => [r.requirement.code, r]));
    expect(byCode["REQ-001"].overall).toBe("FAILED");
    expect(byCode["REQ-001"].evidence.SIMULATION).toHaveLength(1);
    expect(byCode["REQ-001"].evidence.TEST).toHaveLength(1);
    expect(byCode["REQ-002"].overall).toBe("NOT_EVALUATED"); // pending test case without a record
    expect(byCode["REQ-003"].overall).toBe("NO_EVIDENCE");
    expect(m.gaps.map((g) => g.code)).toEqual(["REQ-003"]);
    expect(m.unlinked.map((u) => u.id)).toEqual(["c4"]);
    expect(m.summary).toMatchObject({ FAILED: 1, NOT_EVALUATED: 1, NO_EVIDENCE: 1, PASSED: 0 });
  });
});

describe("misc rules", () => {
  it("progress from milestones", () => {
    expect(milestoneProgress([])).toMatchObject({ percent: 0, total: 0 });
    expect(milestoneProgress([{ status: "COMPLETE" }, { status: "IN_PROGRESS" }, { status: "PENDING" }, { status: "COMPLETE" }])).toMatchObject({ percent: 50, complete: 2, inProgress: 1 });
  });
  it("sequential codes", () => {
    expect(nextCode("REQ", [])).toBe("REQ-001");
    expect(nextCode("REQ", ["REQ-001", "REQ-009", "TC-050", "REQ-x"])).toBe("REQ-010");
    expect(nextCode("TC", ["TC-099"])).toBe("TC-100");
  });
  it("membership roles must match account type", () => {
    expect(memberRoleAllowed("CLIENT", "CLIENT")).toBe(true);
    expect(memberRoleAllowed("CLIENT", "CLIENT_VIEWER")).toBe(true);
    expect(memberRoleAllowed("CLIENT", "LEAD")).toBe(false);
    expect(memberRoleAllowed("CLIENT", "ENGINEER")).toBe(false);
    expect(memberRoleAllowed("ENGINEER", "CLIENT")).toBe(false);
    expect(memberRoleAllowed("ADMIN", "LEAD")).toBe(true);
  });
  it("quotation totals and margin in minor units", () => {
    const t = quotationTotals([{ description: "CAD", quantity: 2, unitPriceMinor: 150000 }, { description: "FEA", quantity: 1, unitPriceMinor: 99999 }], 300000);
    expect(t.totalMinor).toBe(399999);
    expect(t.marginMinor).toBe(99999);
    expect(t.marginPct).toBeCloseTo(25, 1);
    expect(quotationTotals([], null).marginMinor).toBeNull();
  });
  it("CSV escapes and neutralises formulas", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-12.5")).toBe("-12.5");
    expect(csvCell(null)).toBe("");
  });
});
