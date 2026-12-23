/** The Natcadstudios engineering workflow (docs/SPEC.md) with what happens and what the client receives. */
export const WORKFLOW = [
  {
    key: "brief",
    title: "Client brief",
    short: "You describe the problem, constraints and reference material.",
    detail:
      "You submit a structured brief: the problem, operating conditions, materials, deadlines, budget range and any drawings, CAD, sketches or photographs. The brief is stored privately and given a unique reference.",
    receive: ["Enquiry reference", "Confirmation of receipt (nothing is confirmed until reviewed)"],
  },
  {
    key: "consultation",
    title: "Engineering consultation",
    short: "An engineer reviews the brief and discusses it with you.",
    detail:
      "An engineer reviews feasibility and asks for missing information. A consultation (video, phone or on site) clarifies intent, interfaces, load cases and what evidence you actually need.",
    receive: ["Clarifying questions", "Consultation notes on agreed scope"],
  },
  {
    key: "requirements",
    title: "Requirements",
    short: "Measurable acceptance criteria, agreed before modelling starts.",
    detail:
      "Requirements are written as testable statements with thresholds and units where possible (for example a stress or deflection limit). Each requirement is versioned and later linked to the evidence that answers it. A quotation with scope, assumptions and exclusions follows; work starts only after an authorised approval.",
    receive: ["Requirements list", "Quotation with scope, assumptions and timeline"],
  },
  {
    key: "cad",
    title: "3D CAD modelling",
    short: "Parametric parts and assemblies to dimensioned intent.",
    detail:
      "Engineers model parts and assemblies in professional CAD tools. Each upload becomes a revision on the platform; geometry integrity and interference checks run automatically and the model becomes inspectable in the Studio.",
    receive: ["Model revisions in the Studio", "Revision history and change notes"],
  },
  {
    key: "simulation",
    title: "Simulation",
    short: "Real solver runs with recorded inputs.",
    detail:
      "Supported studies (currently linear static structural on single solids) run on the platform's solver worker with an immutable input snapshot: geometry revision, material, loads, constraints and mesh settings. Other analysis types are performed by engineers with external tools and documented.",
    receive: ["Stress and displacement results", "Solver logs and mesh statistics"],
  },
  {
    key: "testing",
    title: "Testing",
    short: "Test plans, procedures and recorded measurements.",
    detail:
      "Where physical or bench testing is in scope, test plans define procedures and acceptance criteria. Measurements are recorded with conditions, evidence files and who performed them.",
    receive: ["Test plans and procedures", "Recorded test evidence"],
  },
  {
    key: "validation",
    title: "Validation",
    short: "Every requirement checked against evidence.",
    detail:
      "Each requirement is assessed as Passed, Failed, Warning or Not evaluated, citing its source — automated check, solver result, physical test or engineering review. Simulation alone is never treated as proof of safety or certification.",
    receive: ["Requirements-vs-evidence matrix", "Open issues and corrective actions"],
  },
  {
    key: "report",
    title: "Technical report",
    short: "Inputs, assumptions, results and limitations — in writing.",
    detail:
      "Reports record the revision analysed, units, materials, solver and version, timestamps, results, assumptions, limitations and validation status, so conclusions can be traced and repeated.",
    receive: ["Technical report (PDF)", "Result visuals and exports"],
  },
  {
    key: "delivery",
    title: "Delivery",
    short: "Released by an authorised engineer to your workspace.",
    detail:
      "Deliverables — CAD, drawings, reports and exports — are released to your client workspace by an authorised team member. You keep access to the models in the Studio and the evidence behind each result.",
    receive: ["Released deliverables", "Ongoing Studio access to your models"],
  },
] as const;
