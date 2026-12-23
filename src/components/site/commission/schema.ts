import { z } from "zod";
import { BUDGET_RANGES, DISCIPLINES, INDUSTRIES, PROJECT_CATEGORIES } from "@/lib/taxonomy";

/** Shared (client + server) validation for the commissioning brief. */

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`);
const optional = (max: number) => text(max).optional().transform((v) => (v ? v : undefined));

export const enquirySchema = z.object({
  projectName: text(160).min(3, "Give the project a short name (3+ characters)"),
  organisation: optional(160),
  contactName: text(120).min(2, "Enter your name"),
  email: z.string().trim().toLowerCase().max(200).email("Enter a valid email address"),
  phone: optional(40).refine((v) => !v || /^[+()\d\s.-]{6,40}$/.test(v), "Enter a valid phone number"),
  industry: z.enum(INDUSTRIES.map((i) => i.slug) as [string, ...string[]], { message: "Choose an industry" }),
  discipline: z.enum(DISCIPLINES as unknown as [string, ...string[]], { message: "Choose a discipline" }),
  category: z.enum(PROJECT_CATEGORIES as unknown as [string, ...string[]], { message: "Choose a project category" }),
  problem: text(4000).min(20, "Describe the engineering problem (at least 20 characters)"),
  description: text(8000).min(20, "Describe the project (at least 20 characters)"),
  modellingWork: optional(4000),
  simulationWork: optional(4000),
  testingWork: optional(4000),
  materialsConditions: optional(4000),
  deadline: optional(200),
  budgetRange: z.union([z.enum(BUDGET_RANGES as unknown as [string, ...string[]]), z.literal("")]).optional().transform((v) => (v ? v : undefined)),
  deliverables: optional(4000),
  notes: optional(4000),
  consent: z.literal(true, { message: "Please confirm consent so we can process your brief" }),
});

export type EnquiryInput = z.input<typeof enquirySchema>;

export const FIELD_LABELS: Record<string, string> = {
  projectName: "Project name",
  organisation: "Organisation",
  contactName: "Contact name",
  email: "Email",
  phone: "Phone",
  industry: "Industry",
  discipline: "Discipline",
  category: "Project category",
  problem: "Engineering problem",
  description: "Project description",
  modellingWork: "Required modelling",
  simulationWork: "Required simulation / analysis",
  testingWork: "Required testing / validation",
  materialsConditions: "Materials & operating conditions",
  deadline: "Deadline",
  budgetRange: "Budget range",
  deliverables: "Expected deliverables",
  notes: "Notes",
  consent: "Consent",
};

/** Honeypot field name — hidden from people, attractive to bots. */
export const HONEYPOT = "company_website";

/** Public enquiry reference format, e.g. NCS-2026-4F7K2Q */
export const REFERENCE_RE = /^NCS-\d{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;
