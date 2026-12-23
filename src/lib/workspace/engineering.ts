/**
 * Pure engineering-workspace rules: test results, traceability, progress, codes, quotation maths.
 * No DB access — unit-tested in web/tests.
 */
import { compare } from "../simulation/config";

export const CHECK_STATUSES = ["PASSED", "FAILED", "WARNING", "NOT_EVALUATED"] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];
export const CHECK_CATEGORIES = [
  "GEOMETRY_INTEGRITY", "UNITS", "INTERFERENCE", "MATERIAL", "MESH_QUALITY", "BOUNDARY_CONDITIONS", "CONVERGENCE", "REQUIREMENT", "TEST_ACCEPTANCE", "TRACEABILITY",
] as const;
export const CHECK_SOURCES = ["AUTOMATED", "SOLVER", "PHYSICAL_TEST", "ENGINEERING_REVIEW"] as const;
export const COMPARATORS = ["<=", "<", ">=", ">", "=="] as const;

// ── Test records ────────────────────────────────────────────────

export function isQuantitative(tc: { comparator: string | null; threshold: number | null }) {
  return Boolean(tc.comparator) && tc.threshold !== null && tc.threshold !== undefined && Number.isFinite(tc.threshold);
}

/** Result implied by the measurement alone. null when the test case has no quantitative criterion. */
export function autoTestResult(tc: { comparator: string | null; threshold: number | null }, measured: number | null | undefined): CheckStatus | null {
  if (!isQuantitative(tc)) return null;
  if (measured === null || measured === undefined || !Number.isFinite(measured)) return "NOT_EVALUATED";
  return compare(measured, tc.comparator!, tc.threshold!) ? "PASSED" : "FAILED";
}

/**
 * Final result of a test record. Quantitative cases are computed from threshold/comparator; the engineer
 * may override, but only with a written justification. Qualitative cases need an explicit result.
 */
export function resolveTestResult(input: {
  testCase: { comparator: string | null; threshold: number | null };
  measured: number | null | undefined;
  requested?: CheckStatus | null;
  overrideNote?: string | null;
}): { ok: true; result: CheckStatus; auto: CheckStatus | null; overridden: boolean } | { ok: false; error: string } {
  const auto = autoTestResult(input.testCase, input.measured);
  const requested = input.requested ?? null;
  if (auto === null) {
    return { ok: true, result: requested ?? "NOT_EVALUATED", auto, overridden: false };
  }
  if (!requested || requested === auto) return { ok: true, result: auto, auto, overridden: false };
  if (!input.overrideNote || input.overrideNote.trim().length < 5)
    return { ok: false, error: `The measured value gives ${auto}. Overriding it to ${requested} requires a justification note.` };
  return { ok: true, result: requested, auto, overridden: true };
}

// ── Traceability ────────────────────────────────────────────────

/** Overall status from a set of evidence: FAILED wins, then WARNING, then NOT_EVALUATED; PASSED only if all passed. */
export function aggregateStatus(statuses: string[]): CheckStatus | "NO_EVIDENCE" {
  if (statuses.length === 0) return "NO_EVIDENCE";
  if (statuses.includes("FAILED")) return "FAILED";
  if (statuses.includes("WARNING")) return "WARNING";
  if (statuses.every((s) => s === "PASSED")) return "PASSED";
  return "NOT_EVALUATED";
}

export type EvidenceGroup = "SIMULATION" | "TEST" | "REVIEW";

export function evidenceGroupOf(source: string): EvidenceGroup {
  if (source === "PHYSICAL_TEST") return "TEST";
  if (source === "ENGINEERING_REVIEW") return "REVIEW";
  return "SIMULATION"; // SOLVER + AUTOMATED (software / solver-derived)
}

export type MatrixCheck = { id: string; name: string; requirementId: string | null; source: string; status: string };
export type MatrixRequirement = { id: string; code: string; title: string; status: string; priority: string };
/** Test cases linked to requirements that have no recorded result yet count as NOT_EVALUATED evidence. */
export type MatrixPendingCase = { id: string; code: string; title: string; requirementId: string | null; hasRecord: boolean };

export type MatrixRow = {
  requirement: MatrixRequirement;
  evidence: Record<EvidenceGroup, { id: string; label: string; status: string }[]>;
  overall: CheckStatus | "NO_EVIDENCE";
};

export function buildTraceability(requirements: MatrixRequirement[], checks: MatrixCheck[], cases: MatrixPendingCase[] = []) {
  const rows: MatrixRow[] = requirements.map((r) => {
    const evidence: MatrixRow["evidence"] = { SIMULATION: [], TEST: [], REVIEW: [] };
    for (const c of checks) if (c.requirementId === r.id) evidence[evidenceGroupOf(c.source)].push({ id: c.id, label: c.name, status: c.status });
    for (const tc of cases)
      if (tc.requirementId === r.id && !tc.hasRecord) evidence.TEST.push({ id: tc.id, label: `${tc.code} ${tc.title} (no record yet)`, status: "NOT_EVALUATED" });
    const all = [...evidence.SIMULATION, ...evidence.TEST, ...evidence.REVIEW].map((e) => e.status);
    return { requirement: r, evidence, overall: aggregateStatus(all) };
  });
  const gaps = rows.filter((r) => r.overall === "NO_EVIDENCE").map((r) => r.requirement);
  const unlinked = checks.filter((c) => !c.requirementId);
  const summary = { PASSED: 0, FAILED: 0, WARNING: 0, NOT_EVALUATED: 0, NO_EVIDENCE: 0 } as Record<string, number>;
  for (const r of rows) summary[r.overall]++;
  return { rows, gaps, unlinked, summary };
}

// ── Progress & codes ────────────────────────────────────────────

export function milestoneProgress(ms: { status: string }[]) {
  const total = ms.length;
  const complete = ms.filter((m) => m.status === "COMPLETE").length;
  const inProgress = ms.filter((m) => m.status === "IN_PROGRESS").length;
  const blocked = ms.filter((m) => m.status === "BLOCKED").length;
  return { total, complete, inProgress, blocked, percent: total ? Math.round((complete / total) * 100) : 0 };
}

/** Next sequential code, e.g. nextCode("REQ", ["REQ-001","REQ-007"], 3) → "REQ-008". */
export function nextCode(prefix: string, existing: string[], pad = 3) {
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  let max = 0;
  for (const c of existing) {
    const m = re.exec(c);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(pad, "0")}`;
}

// ── Membership ──────────────────────────────────────────────────

/** Staff accounts may hold LEAD/ENGINEER; client accounts may hold CLIENT/CLIENT_VIEWER. */
export function memberRoleAllowed(userRole: string, projectRole: string) {
  if (userRole === "CLIENT") return projectRole === "CLIENT" || projectRole === "CLIENT_VIEWER";
  if (userRole === "ADMIN" || userRole === "ENGINEER") return projectRole === "LEAD" || projectRole === "ENGINEER";
  return false;
}

// ── Quotations ──────────────────────────────────────────────────

export type LineItem = { description: string; quantity: number; unitPriceMinor: number };

export function quotationTotals(items: LineItem[], estimatedCostMinor: number | null) {
  const totalMinor = items.reduce((s, i) => s + Math.round(i.quantity * i.unitPriceMinor), 0);
  const marginMinor = estimatedCostMinor === null ? null : totalMinor - estimatedCostMinor;
  const marginPct = estimatedCostMinor === null || totalMinor === 0 ? null : ((totalMinor - estimatedCostMinor) / totalMinor) * 100;
  return { totalMinor, marginMinor, marginPct };
}

export function formatMoney(minor: number, currency = "GBP") {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(minor / 100);
}

/** Normalise stored line items (older rows may use `unitPrice`). */
export function readLineItems(json: unknown): LineItem[] {
  if (!Array.isArray(json)) return [];
  return json.map((r) => {
    const o = r as Record<string, unknown>;
    return {
      description: String(o.description ?? ""),
      quantity: Number(o.quantity ?? 1),
      unitPriceMinor: Number(o.unitPriceMinor ?? o.unitPrice ?? 0),
    };
  });
}

// ── CSV ─────────────────────────────────────────────────────────

export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = v instanceof Date ? v.toISOString() : String(v);
  // Neutralise spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(header: string[], rows: unknown[][]) {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
