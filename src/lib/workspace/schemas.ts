import { z } from "zod";
import { zf } from "./guards";
import { CHECK_STATUSES, COMPARATORS } from "./engineering";

export const quotationSchema = z.object({
  currency: z.enum(["GBP", "EUR", "USD"]).default("GBP"),
  lineItems: z
    .array(
      z.object({
        description: z.string().trim().min(1, "Describe the line item").max(300),
        quantity: z.number().positive().max(100000),
        unitPriceMinor: z.number().int().min(0).max(10_000_000_000),
      }),
    )
    .min(1, "Add at least one line item")
    .max(60),
  estimatedCostMinor: z.number().int().min(0).max(10_000_000_000).nullable().default(null),
  timelineWeeks: z.number().int().min(1).max(520).nullable().default(null),
  scope: z.string().trim().min(10, "Describe the scope (at least 10 characters)").max(10000),
  assumptions: z.string().trim().max(10000).nullable().default(null),
  exclusions: z.string().trim().max(10000).nullable().default(null),
  validUntil: z.preprocess((v) => (v ? new Date(String(v)) : null), z.date().nullable()).default(null),
});

export const checkStatus = z.enum(CHECK_STATUSES);
export const comparator = z.preprocess((v) => (v === "" ? null : v), z.enum(COMPARATORS).nullable()).optional();

export const requirementSchema = z.object({
  title: zf.str(200),
  description: zf.optStr(10000),
  category: z.enum(["PERFORMANCE", "GEOMETRY", "MATERIAL", "INTERFACE", "REGULATORY", "MANUFACTURING", "OTHER"]),
  priority: z.enum(["MUST", "SHOULD", "COULD"]),
  metric: zf.optStr(80),
  comparator,
  threshold: zf.num(),
  unit: zf.optStr(30),
  acceptanceCriteria: zf.optStr(5000),
  status: z.enum(["DRAFT", "ACTIVE", "SUPERSEDED"]),
});

export const planSchema = z.object({
  title: zf.str(200),
  objective: zf.optStr(5000),
  method: zf.optStr(5000),
  equipment: zf.optStr(5000),
  status: z.enum(["DRAFT", "APPROVED", "IN_PROGRESS", "COMPLETE"]).default("DRAFT"),
  clientVisible: zf.bool(),
});

export const caseSchema = z.object({
  title: zf.str(200),
  requirementId: z.preprocess((v) => (v === "" ? null : v), z.string().max(64).nullable()).optional(),
  procedure: zf.str(20000),
  acceptanceCriteria: zf.str(5000),
  comparator,
  threshold: zf.num(),
  unit: zf.optStr(30),
});
