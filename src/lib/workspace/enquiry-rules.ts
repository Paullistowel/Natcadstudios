/**
 * Pure enquiry workflow rules (no DB access) so they can be unit-tested and shared by
 * route handlers and pages. Server handlers are the authority; the UI only mirrors these.
 */
import { ENQUIRY_TRANSITIONS } from "../taxonomy";

export type Role = "ADMIN" | "ENGINEER" | "CLIENT";
export type QuoteLite = { status: string };

/** Decisions that only an administrator may take. Nothing is auto-confirmed. */
export const ADMIN_ONLY_TARGETS = ["APPROVED", "DECLINED", "CONVERTED"] as const;

/**
 * Targets that have their own dedicated workflow endpoint and must not be set through the generic
 * status-change action (they carry side effects: emails, quotation state, project creation).
 */
export const WORKFLOW_ONLY_TARGETS = ["CONVERTED", "INFO_REQUESTED", "QUOTATION_SENT"] as const;

export function isAllowedTransition(from: string, to: string): boolean {
  return (ENQUIRY_TRANSITIONS[from] ?? []).includes(to);
}

/**
 * Validate a generic status change. Returns null when allowed, otherwise
 * `{ status, message }` with the HTTP status the server should answer with.
 */
export function checkStatusChange(input: {
  role: Role;
  from: string;
  to: string;
  quotations: QuoteLite[];
  viaWorkflow?: boolean;
}): { status: number; message: string } | null {
  const { role, from, to, quotations } = input;
  if (role === "CLIENT") return { status: 404, message: "Not found" };
  if (from === to) return { status: 409, message: "The enquiry is already in that status." };
  if (!isAllowedTransition(from, to)) return { status: 409, message: `Cannot move an enquiry from ${from} to ${to}.` };
  if ((ADMIN_ONLY_TARGETS as readonly string[]).includes(to) && role !== "ADMIN")
    return { status: 403, message: "Only an administrator can approve, decline or convert an enquiry." };
  if (!input.viaWorkflow && (WORKFLOW_ONLY_TARGETS as readonly string[]).includes(to))
    return { status: 409, message: "Use the dedicated action for this step (request information, send quotation or convert)." };
  if (to === "AWAITING_APPROVAL" && !quotations.some((q) => q.status === "SENT" || q.status === "ACCEPTED"))
    return { status: 409, message: "A quotation must have been sent before the enquiry can await approval." };
  if (to === "APPROVED" && !quotations.some((q) => q.status === "ACCEPTED"))
    return { status: 409, message: "The client has not accepted a quotation yet. Record the client's acceptance before approving." };
  return null;
}

/** Statuses the given role may move to from `from` via the generic status action (for UI menus). */
export function availableStatusTargets(role: Role, from: string, quotations: QuoteLite[]): string[] {
  return (ENQUIRY_TRANSITIONS[from] ?? []).filter((to) => checkStatusChange({ role, from, to, quotations }) === null);
}

/** Preconditions for converting an enquiry into a project. Returns the list of blockers (empty = OK). */
export function conversionBlockers(input: {
  role: Role;
  status: string;
  quotations: QuoteLite[];
  hasProject: boolean;
  lead?: { role: Role; active: boolean } | null;
  existingClient?: { role: Role } | null;
}): string[] {
  const out: string[] = [];
  if (input.role !== "ADMIN") out.push("Only an administrator can convert an enquiry into a project.");
  if (input.status !== "APPROVED") out.push("The enquiry must be APPROVED before it can be converted.");
  if (!input.quotations.some((q) => q.status === "ACCEPTED")) out.push("An ACCEPTED quotation is required.");
  if (input.hasProject) out.push("This enquiry has already been converted to a project.");
  if (input.lead === null) out.push("Choose a project lead.");
  else if (input.lead && (input.lead.role === "CLIENT" || !input.lead.active)) out.push("The project lead must be an active staff user.");
  if (input.existingClient && input.existingClient.role !== "CLIENT")
    out.push("The enquiry email belongs to a staff account; it cannot be added as the client contact.");
  return out;
}

/** Client may respond to a quotation only while it is SENT and not expired. */
export function quotationResponseBlocker(q: { status: string; validUntil: Date | null }, now = new Date()): string | null {
  if (q.status !== "SENT") return "This quotation is not awaiting a response.";
  if (q.validUntil && q.validUntil.getTime() < now.getTime()) return "This quotation has expired. Please contact the team for a revised quotation.";
  return null;
}

// ── Brief → draft requirements ──────────────────────────────────

export type BriefLike = {
  problem: string;
  description: string;
  modellingWork?: string | null;
  simulationWork?: string | null;
  testingWork?: string | null;
  materialsConditions?: string | null;
  deadline?: string | null;
  deliverables?: string | null;
};

export type DraftRequirement = { title: string; description: string; category: string };

function splitItems(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
  // A list (several lines) becomes several requirements; prose stays one requirement.
  return lines.length > 1 ? lines : [text.trim()];
}

function titleOf(prefix: string, text: string) {
  const first = text.replace(/\s+/g, " ").trim();
  const short = first.length > 90 ? `${first.slice(0, 87).trimEnd()}…` : first;
  return `${prefix}: ${short}`;
}

/**
 * Derive DRAFT requirements from the client's brief. This only restructures what the client wrote:
 * no thresholds or metrics are invented — engineers refine each draft into a verifiable requirement.
 */
export function deriveDraftRequirements(brief: BriefLike): DraftRequirement[] {
  const sections: [string, string | null | undefined, string][] = [
    ["Modelling", brief.modellingWork, "GEOMETRY"],
    ["Analysis", brief.simulationWork, "PERFORMANCE"],
    ["Testing", brief.testingWork, "OTHER"],
    ["Materials & conditions", brief.materialsConditions, "MATERIAL"],
    ["Deliverable", brief.deliverables, "OTHER"],
    ["Schedule", brief.deadline, "OTHER"],
  ];
  const out: DraftRequirement[] = [
    {
      title: titleOf("Problem", brief.problem),
      description: `From the client brief.\n\nProblem: ${brief.problem.trim()}\n\nDescription: ${brief.description.trim()}`,
      category: "PERFORMANCE",
    },
  ];
  for (const [label, text, category] of sections) {
    if (!text || !text.trim()) continue;
    for (const item of splitItems(text)) {
      out.push({ title: titleOf(label, item), description: `From the client brief (${label.toLowerCase()}): ${item}`, category });
    }
  }
  return out.slice(0, 30);
}

export const DEFAULT_MILESTONES = ["Requirements", "CAD modelling", "Simulation", "Testing", "Validation", "Report", "Delivery"] as const;
