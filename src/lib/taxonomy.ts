/** Shared vocabularies for enquiries, projects, portfolio filters and the asset library. */

export const INDUSTRIES = [
  { slug: "agriculture", name: "Agriculture & AgriTech" },
  { slug: "aerospace", name: "Aviation & Aerospace" },
  { slug: "mechanical-manufacturing", name: "Mechanical Engineering & Manufacturing" },
  { slug: "civil-structural", name: "Civil & Structural Engineering" },
  { slug: "robotics-automation", name: "Robotics & Automation" },
  { slug: "networking-infrastructure", name: "Networking & Data Infrastructure" },
  { slug: "materials", name: "Material Engineering" },
  { slug: "biomedical", name: "Biomedical Engineering & Medical Devices" },
  { slug: "energy-power", name: "Energy & Power Systems" },
  { slug: "automotive-transport", name: "Automotive & Transportation" },
] as const;

export const DISCIPLINES = [
  "Mechanical design",
  "Structural analysis",
  "Fluid dynamics",
  "Thermal engineering",
  "Mechanisms & motion",
  "Materials engineering",
  "Mechatronics",
  "Product development",
  "Reverse engineering",
  "Technical documentation",
  "Software engineering",
  "UI/UX design",
] as const;

export const PROJECT_CATEGORIES = [
  "New product design",
  "Redesign / optimisation",
  "Reverse engineering",
  "Analysis & simulation only",
  "Testing & validation",
  "Documentation & drawings",
  "Research & feasibility",
  "Visualisation",
] as const;

export const PROJECT_TYPES = [
  { key: "CAD_MODELLING", label: "CAD modelling" },
  { key: "SIMULATION", label: "Simulation" },
  { key: "VALIDATION_TESTING", label: "Validation & testing" },
  { key: "PRODUCT_DEVELOPMENT", label: "Product development" },
  { key: "ROBOTICS", label: "Robotics" },
  { key: "MATERIAL_ANALYSIS", label: "Material analysis" },
  { key: "BIOMEDICAL", label: "Biomedical engineering" },
  { key: "SOFTWARE", label: "Software" },
] as const;

export const BUDGET_RANGES = ["Under £2,500", "£2,500 – £10,000", "£10,000 – £50,000", "£50,000+", "Not sure yet"] as const;

export const OWNERSHIP = {
  NATCAD_OWNED: "Natcadstudios-owned",
  CLIENT_OWNED: "Client-owned",
  LICENSED_THIRD_PARTY: "Licensed third-party",
  OPEN_SOURCE: "Open-source",
  SYNTHETIC_DEMO: "Synthetic demonstration",
} as const;

export const DESIGNATION = {
  CLIENT: "Client project",
  INTERNAL_DEMO: "Natcadstudios design",
  SYNTHETIC_DEMO: "Synthetic demonstration",
} as const;

export const ENQUIRY_STATUS_LABEL: Record<string, string> = {
  NEW: "New",
  UNDER_REVIEW: "Under review",
  INFO_REQUESTED: "Information requested",
  CONSULTATION: "Consultation",
  QUOTATION_SENT: "Quotation sent",
  AWAITING_APPROVAL: "Awaiting approval",
  APPROVED: "Approved",
  DECLINED: "Declined",
  CONVERTED: "Commissioned",
};

/** Allowed enquiry status transitions (enforced server-side). */
export const ENQUIRY_TRANSITIONS: Record<string, string[]> = {
  NEW: ["UNDER_REVIEW", "DECLINED"],
  UNDER_REVIEW: ["INFO_REQUESTED", "CONSULTATION", "QUOTATION_SENT", "DECLINED"],
  INFO_REQUESTED: ["UNDER_REVIEW", "CONSULTATION", "DECLINED"],
  CONSULTATION: ["UNDER_REVIEW", "QUOTATION_SENT", "DECLINED"],
  QUOTATION_SENT: ["AWAITING_APPROVAL", "UNDER_REVIEW", "DECLINED"],
  AWAITING_APPROVAL: ["APPROVED", "DECLINED", "UNDER_REVIEW"],
  APPROVED: ["CONVERTED"],
  DECLINED: ["UNDER_REVIEW"],
  CONVERTED: [],
};

export const PROJECT_STATUS_LABEL: Record<string, string> = {
  PLANNING: "Planning",
  ACTIVE: "Active",
  ON_HOLD: "On hold",
  IN_REVIEW: "In review",
  DELIVERED: "Delivered",
  CLOSED: "Closed",
};

export function industryName(slug: string) {
  return INDUSTRIES.find((i) => i.slug === slug)?.name ?? slug;
}
