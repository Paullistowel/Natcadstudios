/**
 * Content seed: services, industries and portfolio (public website content).
 *
 * Idempotent: every record is upserted by slug. Updates overwrite copy but never the `published` flag (admins control
 * publication), and portfolio updates never touch `metrics` (verified values only) or null an existing model link.
 * The synthetic portfolio entries of earlier versions are removed; see RETIRED_PORTFOLIO.
 *
 * Text budget (docs/DESIGN_SYSTEM.md): summary at most 16 words, body at most 120 words, lists at most 5 short items.
 * The seed refuses to run when copy exceeds it.
 *
 * Honesty rules (docs/BUILD_BRIEF.md): no invented clients, statistics, testimonials, certifications or numeric results.
 * Availability labels describe exactly what the platform executes. "(platform)" and "(engineer-delivered)" at the end of
 * a simulation type are read by the industry pages.
 *
 * Run: cd web && npx tsx prisma/seed-content.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

/** Join body blocks with blank lines (renderer: "## " subheading, "- " bullets, blank-line paragraphs). */
const body = (...blocks: string[]) => blocks.join("\n\n");
const list = (...items: string[]) => items.map((i) => `- ${i}`).join("\n");

type Group = "DESIGN" | "ANALYSIS" | "VALIDATION" | "DOCUMENTATION" | "SECTOR" | "SOFTWARE" | "DIGITAL";
type Availability = "IMPLEMENTED" | "MANUAL" | "PLANNED";

interface ServiceSeed {
  slug: string;
  title: string;
  summary: string;
  body: string;
  group: Group;
  availability: Availability;
  availabilityNote: string;
  deliverables: string[];
}

const NOT_CERTIFIED = "Simulation alone does not certify that a part is safe.";

// ─────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────

const SOFTWARE_NOTE = "Designed, built and tested by our software engineers.";
const DIGITAL_NOTE = "Delivered by our designers and engineers, working with your team.";

const SERVICES: ServiceSeed[] = [
  // SOFTWARE
  {
    slug: "custom-software-engineering",
    title: "Custom software",
    summary: "Software written for the way your business works.",
    group: "SOFTWARE",
    availability: "MANUAL",
    availabilityNote: SOFTWARE_NOTE,
    deliverables: ["Requirements and scope", "Working software", "Source code", "Automated tests", "Handover notes"],
    body: body(
      "We start with the task your team needs to complete, then build the smallest system that does it reliably.",
      "## What we cover",
      list("Internal tools and workflows", "Data capture and reporting", "Migration from spreadsheets or older systems", "Testing and release"),
    ),
  },
  {
    slug: "web-application-development",
    title: "Web applications",
    summary: "Secure browser applications for customers, partners and teams.",
    group: "SOFTWARE",
    availability: "MANUAL",
    availabilityNote: SOFTWARE_NOTE,
    deliverables: ["Interface design", "Web application", "User accounts and roles", "Automated tests", "Deployment guide"],
    body: body(
      "Our own platform is a web application: accounts, permissions, file handling, background work and live 3D, all in the browser.",
      "## Typical work",
      list("Client and supplier portals", "Dashboards", "Booking and ordering systems", "3D viewers and configurators"),
    ),
  },
  {
    slug: "mobile-application-development",
    title: "Mobile applications",
    summary: "Apps for phones and tablets, designed for real working conditions.",
    group: "SOFTWARE",
    availability: "MANUAL",
    availabilityNote: SOFTWARE_NOTE,
    deliverables: ["Clickable prototype", "iOS and Android app", "Connected services", "Test records", "Release support"],
    body: body(
      "We design for the setting first: one hand free, weak signal, bright light or gloves.",
      "## What we agree early",
      list("Devices and platforms", "Offline behaviour", "Sign-in and data storage", "Store release and updates"),
    ),
  },
  {
    slug: "enterprise-software-solutions",
    title: "Enterprise software",
    summary: "Systems that hold up across departments, roles and sites.",
    group: "SOFTWARE",
    availability: "MANUAL",
    availabilityNote: SOFTWARE_NOTE,
    deliverables: ["System design", "Role and access model", "Core application", "Audit records", "Operations guide"],
    body: body(
      "Larger systems fail at the joins. We define ownership of data, access rules and records before building screens.",
      "## Built in from the start",
      list("Role-based access", "Audit history", "Backups and recovery", "Staged rollout"),
    ),
  },
  {
    slug: "api-development-integrations",
    title: "APIs and integrations",
    summary: "Reliable connections between the systems you already use.",
    group: "SOFTWARE",
    availability: "MANUAL",
    availabilityNote: SOFTWARE_NOTE,
    deliverables: ["Interface specification", "API or connector", "Monitoring", "Error handling", "Developer documentation"],
    body: body(
      "We document the contract between two systems first, so either side can change without breaking the other.",
      "## Common connections",
      list("Business and accounting systems", "CAD and product data", "Payments and messaging", "Machine and sensor data"),
    ),
  },
  {
    slug: "digital-product-engineering",
    title: "Digital product engineering",
    summary: "Software and hardware for one product, planned together.",
    group: "SOFTWARE",
    availability: "MANUAL",
    availabilityNote: SOFTWARE_NOTE,
    deliverables: ["Product roadmap", "Prototype", "Electronics and enclosure model", "Connected software", "Test plan"],
    body: body(
      "When a product has a housing, a circuit board and an app, decisions in one affect the others. We keep them in one plan.",
      "## Stages",
      list("Concept and feasibility", "Prototype", "Pilot", "Production release"),
    ),
  },

  // DIGITAL
  {
    slug: "ui-ux-design",
    title: "UI and UX design",
    summary: "Interfaces that people understand the first time.",
    group: "DIGITAL",
    availability: "MANUAL",
    availabilityNote: DIGITAL_NOTE,
    deliverables: ["User flows", "Wireframes", "Interface design", "Clickable prototype", "Design system"],
    body: body(
      "We design around the tasks people repeat most, and test the difficult screens before any code is written.",
      "## How we work",
      list("Interviews and task review", "Flows and wireframes", "Visual design", "Usability checks"),
    ),
  },
  {
    slug: "digital-transformation",
    title: "Digital transformation",
    summary: "Moving paper, spreadsheets and disconnected files into one system.",
    group: "DIGITAL",
    availability: "MANUAL",
    availabilityNote: DIGITAL_NOTE,
    deliverables: ["Process review", "Priority plan", "Pilot", "Data migration", "Training material"],
    body: body(
      "We change one process at a time and measure whether it helped before moving to the next.",
      "## Where we start",
      list("Drawings and document control", "Requests and approvals", "Inspection and test records", "Reporting"),
    ),
  },
  {
    slug: "technical-consulting",
    title: "Technical consulting",
    summary: "Independent engineering and software advice before you commit.",
    group: "DIGITAL",
    availability: "MANUAL",
    availabilityNote: DIGITAL_NOTE,
    deliverables: ["Findings report", "Options with trade-offs", "Cost and risk notes", "Recommended plan"],
    body: body(
      "You receive a written recommendation, with the reasons and the alternatives we rejected.",
      "## We can review",
      list("Product concepts", "CAD and data practices", "Software architecture", "Supplier proposals"),
    ),
  },
  {
    slug: "engineering-visualisation",
    title: "Engineering visualisation",
    summary: "Renders, animation and interactive 3D from your CAD data.",
    group: "DIGITAL",
    availability: "MANUAL",
    availabilityNote: DIGITAL_NOTE,
    deliverables: ["Still renders", "Exploded animation", "Product film", "Interactive web model"],
    body: body(
      "Everything is made from the engineering model, so the picture and the product agree.",
      "## Used for",
      list("Product launches", "Sales and tenders", "Assembly and service guides", "Training"),
    ),
  },

  // DESIGN
  {
    slug: "cad-modelling-mechanical-design",
    title: "CAD modelling",
    summary: "Parametric parts and assemblies, built for how they are used and made.",
    group: "DESIGN",
    availability: "MANUAL",
    availabilityNote: "Modelled by our engineers in external CAD. Finished models open in the Studio.",
    deliverables: ["Native CAD files", "STEP, IGES or STL exports", "Revision history", "Design notes"],
    body: body(
      "Interfaces and datums come first, so a model survives revision instead of being rebuilt.",
      "## What we account for",
      list("Manufacturing route", "Mating faces and clearances", "Clean geometry for analysis", "Material and finish"),
    ),
  },
  {
    slug: "product-design-development",
    title: "Product development",
    summary: "From written brief to a model and drawings ready for prototyping.",
    group: "DESIGN",
    availability: "MANUAL",
    availabilityNote: "Designed by our engineers in external tools. Requirements and evidence are tracked on the platform.",
    deliverables: ["Requirements register", "Concept options", "Detailed CAD", "Prototype drawings", "Review records"],
    body: body(
      "We agree requirements and acceptance criteria before detailed design begins.",
      "## Stages",
      list("Requirements", "Concepts", "Embodiment", "Detail design", "Verification plan"),
      "Every requirement is linked to its evidence. Those without evidence stay marked as not evaluated.",
    ),
  },
  {
    slug: "assembly-modelling-exploded-views",
    title: "Assembly modelling",
    summary: "Structured assemblies and exploded views that show how a product goes together.",
    group: "DESIGN",
    availability: "MANUAL",
    availabilityNote: "Assembled by our engineers in external CAD. The Studio shows the part tree and exploded view.",
    deliverables: ["Assembly CAD", "Bill of materials", "Exploded views", "Clearance notes"],
    body: body(
      "Sub-assemblies follow the build sequence, and constraints follow the real locating features.",
      "## In the Studio",
      list("Browse the part tree", "Isolate or hide parts", "Section and measure", "Explode the assembly"),
    ),
  },
  {
    slug: "reverse-engineering",
    title: "Reverse engineering",
    summary: "Editable CAD from old drawings, scans or physical parts.",
    group: "DESIGN",
    availability: "MANUAL",
    availabilityNote: "Delivered by our engineers. Scan processing uses external tools.",
    deliverables: ["Parametric CAD model", "Source of each dimension", "Deviation notes", "Neutral exports"],
    body: body(
      "We recover the intended geometry and state which dimensions were measured and which were inferred.",
      "## Sources",
      list("Legacy drawings", "Point clouds and meshes", "Measured parts", "Photographs and mating parts"),
      "You receive clean parametric geometry, not a fitted mesh.",
    ),
  },

  // ANALYSIS
  {
    slug: "structural-fea",
    title: "Structural FEA",
    summary: "Linear static stress and displacement for single-solid parts, solved on the platform.",
    group: "ANALYSIS",
    availability: "IMPLEMENTED",
    availabilityNote:
      "On the platform: linear static, single-solid STEP, IGES or BREP. Nonlinear, contact, multi-body, fatigue and buckling work is engineer-delivered.",
    deliverables: ["Validated study setup", "Solver log and version", "Stress and displacement fields", "Criteria check", "PDF report"],
    body: body(
      "Each study is tied to one model revision and records its inputs, mesh and solver version.",
      "## On the platform",
      list("Tetrahedral mesh (gmsh)", "Linear elastic, isotropic material", "Fixed faces, forces and pressures", "Fields and maximum values from the solver"),
      "## Limits",
      `Results depend on the loads, supports, mesh and material data. ${NOT_CERTIFIED}`,
    ),
  },
  {
    slug: "modal-analysis",
    title: "Modal analysis",
    summary: "Natural frequencies and mode shapes for single-solid parts, solved on the platform.",
    group: "ANALYSIS",
    availability: "IMPLEMENTED",
    availabilityNote:
      "On the platform: undamped, single solid, 1 to 20 modes. Damped, forced, random and assembly studies are engineer-delivered.",
    deliverables: ["Validated modal study", "Natural frequencies", "Effective modal mass", "Animated mode shapes", "PDF report"],
    body: body(
      "Keep the first mode clear of motor, rotor or machinery excitation.",
      "## On the platform",
      list("Quadratic tetrahedral mesh", "Fixed or free supports", "Up to 20 modes", "First-frequency criterion"),
      "## Limits",
      `Mode shapes have no physical amplitude, so they give no stress. Real supports are softer than ideal ones. ${NOT_CERTIFIED}`,
    ),
  },
  {
    slug: "cfd",
    title: "Fluid dynamics (CFD)",
    summary: "Pressure drop, flow distribution and airflow studies by our engineers.",
    group: "ANALYSIS",
    availability: "MANUAL",
    availabilityNote: "Delivered by our engineers with external CFD tools. No CFD solver runs on the platform yet.",
    deliverables: ["Flow domain and boundaries", "Mesh and solver summary", "Pressure and velocity views", "Findings and limits"],
    body: body(
      "Best for steady or mildly transient flow where the boundary conditions can be established.",
      "## Typical studies",
      list("Ducts, manifolds and valves", "Enclosure airflow", "Wind loading on equipment", "Design comparisons"),
      "Multiphase flow, combustion and strong fluid–structure coupling are assessed case by case.",
    ),
  },
  {
    slug: "thermal-analysis",
    title: "Thermal analysis",
    summary: "Steady-state temperature and heat flow for single-solid parts, solved on the platform.",
    group: "ANALYSIS",
    availability: "IMPLEMENTED",
    availabilityNote:
      "On the platform: steady conduction with convection, single solid, constant conductivity. Radiation, transient, contact and multi-part studies are engineer-delivered.",
    deliverables: ["Thermal model and heat loads", "Temperature and heat-flux fields", "Energy balance", "Hot spots", "PDF report"],
    body: body(
      "See where heat goes and which change moves the hot spot.",
      "## On the platform",
      list("Fixed temperatures", "Heat flux and volumetric heat", "Convection with a stated coefficient", "Heat in against heat out"),
      "## Limits",
      `Film coefficients are inputs, not computed from airflow, and radiation is not modelled. ${NOT_CERTIFIED}`,
    ),
  },
  {
    slug: "motion-mechanism-simulation",
    title: "Motion simulation",
    summary: "Range of motion, clearance and joint loads for linkages and actuators.",
    group: "ANALYSIS",
    availability: "MANUAL",
    availabilityNote: "Delivered by our engineers with external motion tools. No motion solver runs on the platform yet.",
    deliverables: ["Mechanism model", "Clearance through travel", "Joint and actuator loads", "Motion studies"],
    body: body(
      "We exercise the mechanism through its full travel.",
      "## Questions answered",
      list("Does it reach every position?", "Do any parts collide?", "How do joint loads vary?", "Which position is worst for stress?"),
      "Joint loads can then feed a structural study, with their source recorded.",
    ),
  },
  {
    slug: "material-selection-analysis",
    title: "Material selection",
    summary: "Materials weighed on stiffness, strength, mass, environment, process and cost.",
    group: "ANALYSIS",
    availability: "MANUAL",
    availabilityNote: "Selected by our engineers. Library values are indicative handbook data, not certified design data.",
    deliverables: ["Requirements summary", "Shortlist and trade-offs", "Recommended grade", "Data sources"],
    body: body(
      "The choice starts from what the part must do, and states the data it rests on.",
      "## What we weigh",
      list("Stiffness and strength to mass", "Temperature, moisture and chemicals", "Fatigue and fracture", "Process, supply and cost"),
      "Design sign-off needs supplier-certified properties for the exact grade and condition.",
    ),
  },
  {
    slug: "platform-solver-roadmap",
    title: "CFD and motion solvers",
    summary: "Planned solvers for the same traceable pipeline. Not available yet.",
    group: "ANALYSIS",
    availability: "PLANNED",
    availabilityNote: "Planned. No solver currently runs CFD or motion studies on the platform.",
    deliverables: ["Not yet available on the platform", "Engineer-delivered studies today"],
    body: body(
      "CFD and motion study types exist in the platform as integration points only. They will be labelled as available once a solver is connected and verified.",
      "Until then, our engineers deliver both with external tools.",
    ),
  },

  // VALIDATION
  {
    slug: "design-validation",
    title: "Design validation",
    summary: "Every requirement linked to its evidence, with gaps left visible.",
    group: "VALIDATION",
    availability: "IMPLEMENTED",
    availabilityNote: "On the platform: traceability and automated checks. Engineering judgement remains a human review.",
    deliverables: ["Requirements register", "Validation matrix", "Linked evidence", "Corrective actions"],
    body: body(
      "Each requirement carries one status and the evidence behind it.",
      "## Evidence",
      list("Automated geometry checks", "Solver results", "Physical test records", "Engineering review"),
      `Nothing passes by default: a requirement without evidence reads "Not evaluated". ${NOT_CERTIFIED}`,
    ),
  },
  {
    slug: "geometry-integrity-interference-checks",
    title: "Geometry checks",
    summary: "Automated integrity and interference checks on uploaded models.",
    group: "VALIDATION",
    availability: "IMPLEMENTED",
    availabilityNote: "On the platform: automatic checks, recorded for engineering review. Some checks do not apply to mesh files.",
    deliverables: ["Check record per revision", "Interference report", "Size and unit check", "Review notes"],
    body: body(
      "Problems found at upload cost less than problems found at meshing.",
      "## Checked",
      list("Closed solids", "Degenerate faces", "Plausible units and size", "Overlapping bodies"),
      "A check that did not run is shown as not evaluated. A flag asks for review; it is not a verdict.",
    ),
  },
  {
    slug: "studio-model-inspection",
    title: "Studio inspection",
    summary: "Orbit, section, measure and compare models in the browser.",
    group: "VALIDATION",
    availability: "IMPLEMENTED",
    availabilityNote: "On the platform: STEP, IGES, BREP, STL, OBJ and glTF. The Studio inspects geometry; it does not edit it.",
    deliverables: ["View of each revision", "Part tree and exploded view", "Sections and measurements", "Revision comparison"],
    body: body(
      "No CAD licence and nothing to install.",
      "## Tools",
      list("Part tree, isolate and hide", "Section planes", "Distance and angle in millimetres", "Exploded view", "Saved views"),
      "glTF files keep their own materials and part names. Structural studies need STEP, IGES or BREP.",
    ),
  },
  {
    slug: "prototype-testing-test-planning",
    title: "Prototype testing",
    summary: "Test plans, records and evidence tied to each requirement.",
    group: "VALIDATION",
    availability: "MANUAL",
    availabilityNote: "Tests are physical, run by engineers with you or at an agreed facility. Records are kept on the platform.",
    deliverables: ["Test plan", "Procedures and criteria", "Test records", "Test-to-simulation notes"],
    body: body(
      "Physical tests cover what simulation cannot settle.",
      "## Each test states",
      list("The requirement", "Set-up and instruments", "Loads and steps", "The pass criterion"),
      "Results are entered with evidence attached. Differences from simulation are explained, not averaged away.",
    ),
  },
  {
    slug: "product-optimisation",
    title: "Product optimisation",
    summary: "Structured design iterations toward lower mass, cost or deflection.",
    group: "VALIDATION",
    availability: "MANUAL",
    availabilityNote: "Delivered by our engineers. No automated topology or parametric optimisation runs on the platform.",
    deliverables: ["Objectives and constraints", "Compared variants", "Revised CAD", "Re-validation record"],
    body: body(
      "We change one thing at a time and compare variants under identical loads.",
      "## Typical goals",
      list("Less mass at equal stiffness", "Lower peak stress", "Fewer parts", "Simpler manufacture"),
      "The chosen variant is checked again against the original requirements.",
    ),
  },

  // DOCUMENTATION
  {
    slug: "technical-drawings-documentation",
    title: "Technical drawings",
    summary: "Manufacturing drawings, parts lists and assembly instructions.",
    group: "DOCUMENTATION",
    availability: "MANUAL",
    availabilityNote: "Drawn by our engineers in external CAD. Released drawings are revision-controlled on the platform.",
    deliverables: ["Detail and assembly drawings", "GD&T where needed", "Parts lists", "Assembly instructions"],
    body: body(
      "A drawing should leave the workshop with no questions.",
      "## Included",
      list("Functional datums and tolerances", "Material and finish", "Fits and threads", "Inspection dimensions"),
      "Every sheet carries its model revision.",
    ),
  },
  {
    slug: "engineering-reports-visualisation",
    title: "Reports and visualisation",
    summary: "Traceable PDF reports and clear images from recorded results.",
    group: "DOCUMENTATION",
    availability: "IMPLEMENTED",
    availabilityNote: "On the platform: PDF and CSV from stored solver output. Interpretation is written by engineers.",
    deliverables: ["PDF report per study", "Result images", "CSV export", "Engineer commentary"],
    body: body(
      "Every figure comes from stored solver output.",
      "## Each report records",
      list("Model revision and file hash", "Loads, supports and material", "Mesh and solver version", "Assumptions and limits"),
      NOT_CERTIFIED,
    ),
  },

  // SECTOR
  {
    slug: "robotics-automation",
    title: "Robotics and automation",
    summary: "Grippers, fixtures and tooling designed around payload, reach and cycle.",
    group: "SECTOR",
    availability: "MANUAL",
    availabilityNote: "Engineer-delivered. Single-solid parts can be solved on the platform; motion studies use external tools.",
    deliverables: ["Tooling and fixture CAD", "Payload assessment", "Structural studies", "Clearance review", "Drawings"],
    body: body(
      "Mass at the end of an arm costs speed and accuracy, so stiffness comes first.",
      "## Typical work",
      list("Gripper fingers", "End-of-arm plates", "Part nests and fixtures", "Sensor brackets"),
      "Robot programming, controls and cell safety assessment are outside our scope.",
    ),
  },
  {
    slug: "biomedical-device-modelling",
    title: "Biomedical devices",
    summary: "Engineering support for device models, rigs and fixtures. Non-clinical.",
    group: "SECTOR",
    availability: "MANUAL",
    availabilityNote: "Engineer-delivered, non-clinical support. We make no regulatory, clinical or biocompatibility claims.",
    deliverables: ["Device and fixture CAD", "Comparative studies", "Bench-test fixtures", "Design-file documents"],
    body: body(
      "We work on the mechanics of devices and equipment.",
      "## Typical work",
      list("Housings and frames", "Prosthetic and orthotic components", "Bench-test rigs", "Design comparisons"),
      "The legal manufacturer remains responsible for risk management, clinical evaluation and approval.",
    ),
  },
  {
    slug: "agricultural-equipment-smart-farming",
    title: "Agricultural equipment",
    summary: "Mounts, frames and sensor housings built for field conditions.",
    group: "SECTOR",
    availability: "MANUAL",
    availabilityNote: "Engineer-delivered. Single-solid mounts can be solved on the platform; fatigue and multi-body work uses external tools.",
    deliverables: ["Implement and mount CAD", "Load cases", "Structural studies", "Housing review", "Drawings"],
    body: body(
      "Field loads are rough and repeated, so load cases cover transport, lifting and work.",
      "## Typical work",
      list("Hitch and drawbar mounts", "Sensor arms", "Electronics housings", "Retrofit brackets"),
      "Uncertain loads are flagged for field measurement.",
    ),
  },
  {
    slug: "aerospace-aviation-support",
    title: "Aerospace support",
    summary: "Lightweight parts, assemblies and rigs. No airworthiness claims.",
    group: "SECTOR",
    availability: "MANUAL",
    availabilityNote: "Engineer-delivered design and analysis support. We are not an approved design organisation and make no airworthiness claims.",
    deliverables: ["Part and assembly CAD", "Comparative studies", "Material trade-offs", "Design documents"],
    body: body(
      "Every gram removed needs a load path that still works.",
      "## Typical work",
      list("Rotor and drive-train models", "Machined brackets", "UAV structures", "Test rigs and ground equipment"),
      "Our work is engineering input to the responsible organisation's own compliance process.",
    ),
  },
  {
    slug: "networking-infrastructure-visualisation",
    title: "Network infrastructure",
    summary: "Brackets, trays and rack hardware, with 3D layouts for review.",
    group: "SECTOR",
    availability: "MANUAL",
    availabilityNote: "Engineer-delivered. Brackets can be solved on the platform; enclosure thermal and airflow studies use external tools.",
    deliverables: ["Bracket and enclosure CAD", "3D layout models", "Bracket checks", "Routing review"],
    body: body(
      "Physical layouts are easier to approve when everyone can walk around them.",
      "## Typical work",
      list("Cable trays and supports", "Rack hardware", "Equipment enclosures", "Room and riser layouts"),
      "Network design and electrical certification are outside our scope.",
    ),
  },
];

// ─────────────────────────────────────────────────────────────
// Industries (slugs and names match web/src/lib/taxonomy.ts)
// ─────────────────────────────────────────────────────────────

interface IndustrySeed {
  slug: string;
  name: string;
  summary: string;
  body: string;
  useCases: string[];
  simulationTypes: string[];
  workflow: string[];
}

const STATIC = "Linear static, single solid (platform)";
const MODAL = "Modal, single solid (platform)";
const THERMAL = "Steady-state thermal, single solid (platform)";

const INDUSTRIES: IndustrySeed[] = [
  {
    slug: "agriculture",
    name: "Agriculture & AgriTech",
    summary: "Mounts, frames and housings for shock, vibration and weather.",
    body: body(
      "Implements see stones, furrows and long cyclic loading. Sensors must stay aligned through all of it.",
      "Weld toes and bolt holes usually govern life, not static strength. Loads we cannot establish on paper are marked for field measurement.",
    ),
    useCases: ["Linkage and hitch mounts", "Sensor and camera arms", "Electronics housings", "Wear-part holders", "Precision-farming retrofits"],
    simulationTypes: [STATIC, "Fatigue from field loads (engineer-delivered)", "Weld assessment (engineer-delivered)", "Linkage motion (engineer-delivered)"],
    workflow: ["Duty and environment", "Load cases", "CAD", "Analysis", "Field-test plan and drawings"],
  },
  {
    slug: "aerospace",
    name: "Aviation & Aerospace",
    summary: "Rotor, drive-train and propulsion models, plus lightweight structures.",
    body: body(
      "Stiffness to mass governs. Load paths stay direct, and geometry follows its machining or additive process.",
      "Our Chimera helicopter shows the depth of modelling: rotor system, gearboxes, engine pod and airframe down to individual gears and blades.",
      "We make no certification or airworthiness claims. For certified aircraft, our work is input to the responsible organisation's compliance process.",
    ),
    useCases: ["Rotor and transmission models", "Engine and nacelle models", "Machined brackets", "UAV arms and mounts", "Test rigs"],
    simulationTypes: [STATIC, MODAL, "Buckling of thin sections (engineer-delivered)", "Composite laminates (engineer-delivered)", "Random vibration (engineer-delivered)"],
    workflow: ["Interfaces and mass target", "CAD", "Load cases", "Variant comparison", "Drawings and report"],
  },
  {
    slug: "mechanical-manufacturing",
    name: "Mechanical Engineering & Manufacturing",
    summary: "Machine parts, gearboxes and mechanisms, drawn to be made.",
    body: body(
      "Good parts fit their process. We design for the machine, tooling and inspection that will make them.",
      "Tolerances go where function needs them and nowhere else.",
    ),
    useCases: ["Gears, shafts and housings", "Brackets and frames", "Jigs and fixtures", "Mechanisms", "Legacy part redesign"],
    simulationTypes: [STATIC, MODAL, THERMAL, "Contact and assembly behaviour (engineer-delivered)", "Fatigue (engineer-delivered)"],
    workflow: ["Function and process", "CAD", "Analysis", "Fit and interference review", "Drawings"],
  },
  {
    slug: "civil-structural",
    name: "Civil & Structural Engineering",
    summary: "Steel details, supports and equipment frames. Engineering support only.",
    body: body(
      "We model and check the mechanical side of structures: brackets, frames, supports and connections.",
      "Building design approval, code compliance and site certification stay with the project's responsible structural engineer.",
    ),
    useCases: ["Equipment support frames", "Brackets and base plates", "Access platforms", "Connection details", "Pipe and cable supports"],
    simulationTypes: [STATIC, "Frame and beam analysis (engineer-delivered)", "Buckling (engineer-delivered)", "Bolted and welded joints (engineer-delivered)"],
    workflow: ["Loads and standards", "CAD", "Analysis", "Connection review", "Drawings for approval"],
  },
  {
    slug: "robotics-automation",
    name: "Robotics & Automation",
    summary: "Grippers, tooling and fixtures sized for payload and cycle.",
    body: body(
      "Tool mass eats payload, and deflection eats accuracy. We design for stiffness first, then clearance through the whole move.",
      "Robot programming, control systems and cell safety assessment are outside our scope.",
    ),
    useCases: ["Gripper fingers", "End-of-arm tooling", "Part nests and fixtures", "Sensor brackets", "Cell frames"],
    simulationTypes: [STATIC, MODAL, "Mechanism motion (engineer-delivered)", "Grip contact (engineer-delivered)", "Cyclic fatigue (engineer-delivered)"],
    workflow: ["Payload and interfaces", "CAD", "Reach and clearance", "Analysis", "Grip trial plan"],
  },
  {
    slug: "networking-infrastructure",
    name: "Networking & Data Infrastructure",
    summary: "Racks, trays, brackets and enclosures, with 3D layouts.",
    body: body(
      "Cable fill grows, and brackets sized for day one get overloaded. We size for the final load and keep access clear.",
      "Network design and electrical certification are outside our scope.",
    ),
    useCases: ["Cable trays and brackets", "Rack hardware", "Outdoor cabinets", "Equipment mounts", "3D room layouts"],
    simulationTypes: [STATIC, THERMAL, "Enclosure airflow (engineer-delivered)", "Wind loading (engineer-delivered)"],
    workflow: ["Equipment and routes", "3D layout", "Hardware CAD", "Analysis", "Drawings"],
  },
  {
    slug: "materials",
    name: "Material Engineering",
    summary: "Material and process choices with their data sources stated.",
    body: body(
      "A material choice is only as good as its data. We state where each property comes from.",
      "Platform library values are indicative handbook data, for comparison only. Sign-off needs supplier-certified properties.",
    ),
    useCases: ["Material shortlists", "Metal to polymer change", "Additive process choice", "Weight reduction", "Test specimen fixtures"],
    simulationTypes: [STATIC, THERMAL, "Nonlinear materials (engineer-delivered)", "Composites (engineer-delivered)"],
    workflow: ["Service conditions", "Shortlist", "Comparison studies", "Coupon-test plan", "Recommendation"],
  },
  {
    slug: "biomedical",
    name: "Biomedical Engineering & Medical Devices",
    summary: "Mechanical design for medical equipment and devices. Non-clinical.",
    body: body(
      "We model the mechanics of equipment, housings and components, such as our phototherapy units.",
      "Our work is non-clinical. We make no regulatory, clinical or biocompatibility claims, and the legal manufacturer remains responsible for approval.",
    ),
    useCases: ["Equipment frames and housings", "Prosthetic components", "Bench-test rigs", "Device concepts", "Design-file drawings"],
    simulationTypes: [STATIC, MODAL, "Contact and soft materials (engineer-delivered)", "Fatigue (engineer-delivered)"],
    workflow: ["Intended use", "Requirements", "CAD", "Comparative analysis", "Bench-test plan"],
  },
  {
    slug: "energy-power",
    name: "Energy & Power Systems",
    summary: "Heat sinks, turbomachinery models, mounts and enclosures.",
    body: body(
      "Temperature and vibration decide the life of power equipment. We set out heat paths and natural frequencies early.",
      "Electrical design, grid compliance and pressure-equipment certification are outside our scope.",
    ),
    useCases: ["Heat sinks and cooling plates", "Turbine and compressor models", "Generator and motor mounts", "Battery enclosures", "Solar and wind brackets"],
    simulationTypes: [THERMAL, STATIC, MODAL, "Cooling airflow (engineer-delivered)", "Transient and radiation (engineer-delivered)"],
    workflow: ["Heat loads and duty", "CAD", "Thermal study", "Vibration check", "Measurement plan"],
  },
  {
    slug: "automotive-transport",
    name: "Automotive & Transportation",
    summary: "Brackets, drive-train parts and mounts for road loads.",
    body: body(
      "Road loads repeat millions of times. We separate the static case from the fatigue case and say which one was checked.",
      "Vehicle type approval and crash certification are outside our scope.",
    ),
    useCases: ["Gears and drive shafts", "Suspension brackets", "Powertrain mounts", "Battery and electronics trays", "Test fixtures"],
    simulationTypes: [STATIC, MODAL, "Fatigue from road loads (engineer-delivered)", "Suspension motion (engineer-delivered)", "Crash and impact (engineer-delivered)"],
    workflow: ["Packaging and loads", "CAD", "Static and modal checks", "Fatigue review", "Test plan"],
  },
];

// ─────────────────────────────────────────────────────────────
// Portfolio: Natcadstudios' own projects, plus one labelled solver study
// ─────────────────────────────────────────────────────────────

interface PortfolioSeed {
  slug: string;
  /** Null for projects shown by film or screenshots. */
  modelSlug: string | null;
  title: string;
  summary: string;
  industry: string;
  disciplines: string[];
  projectTypes: string[];
  designation: "INTERNAL_DEMO" | "SYNTHETIC_DEMO";
  problem: string;
  approach: string;
  testing: string;
  findings: string;
  deliverables: string[];
}

const OWN = "INTERNAL_DEMO" as const;
const GEOMETRY_ONLY = "Geometry only. No analysis or physical test is published for this project.";
const OWN_PROJECT = "A Natcadstudios project, not commissioned work.";

const PORTFOLIO: PortfolioSeed[] = [
  {
    slug: "chimera-helicopter",
    modelSlug: "fuselage-shell",
    title: "Chimera",
    summary: "A compound helicopter, modelled in SOLIDWORKS from airframe to gear teeth.",
    industry: "aerospace",
    disciplines: ["Mechanical design", "Product development"],
    projectTypes: ["CAD_MODELLING", "PRODUCT_DEVELOPMENT"],
    designation: OWN,
    problem: "Design one aircraft in which rotor, drive train, engines and airframe share a single numbered structure.",
    approach: "Each system is its own assembly under one CHM drawing series, so it can be opened, exploded and revised alone.",
    testing: GEOMETRY_ONLY,
    findings: `${OWN_PROJECT} It makes no airworthiness or performance claim.`,
    deliverables: ["SOLIDWORKS assemblies", "Numbered part structure", "Web 3D models", "Renders and design film"],
  },
  {
    slug: "main-rotor-system",
    modelSlug: "main-rotor",
    title: "Main rotor",
    summary: "Four blades, hub, pitch links and swashplate in one assembly.",
    industry: "aerospace",
    disciplines: ["Mechanical design", "Mechanisms & motion"],
    projectTypes: ["CAD_MODELLING"],
    designation: OWN,
    problem: "Carry lift and drive through one hub while every blade stays free to change pitch.",
    approach: "Mast, hub, grips and swashplate are modelled as separate parts, with their bearings, links and nuts in place.",
    testing: GEOMETRY_ONLY,
    findings: `${OWN_PROJECT} Explode it in the Studio to follow the control path from swashplate to blade.`,
    deliverables: ["Rotor assembly CAD", "Named component tree", "Studio model"],
  },
  {
    slug: "main-transmission",
    modelSlug: "main-gearbox",
    title: "Main transmission",
    summary: "Bevel inputs, bull gear and planetary stage in one main gearbox.",
    industry: "aerospace",
    disciplines: ["Mechanical design"],
    projectTypes: ["CAD_MODELLING"],
    designation: OWN,
    problem: "Combine the engine inputs, slow them to rotor speed and feed the tail drive.",
    approach: "Input modules, bull gear, planetary set and tail take-off are modelled with their shafts, bearings and cases.",
    testing: GEOMETRY_ONLY,
    findings: `${OWN_PROJECT} Section it in the Studio to see the gear train inside the case.`,
    deliverables: ["Gearbox assembly CAD", "Individual gear models", "Studio model"],
  },
  {
    slug: "turbofan-propulsion-pod",
    modelSlug: "turbofan-pod",
    title: "Turbofan pod",
    summary: "Side-mounted turbofan with nacelle, pylon and complete internal engine model.",
    industry: "aerospace",
    disciplines: ["Mechanical design"],
    projectTypes: ["CAD_MODELLING"],
    designation: OWN,
    problem: "Add forward thrust without loading the main rotor, in a pod that mounts to the airframe.",
    approach: "Fan, compressor, combustor and turbine are modelled on a common axis inside the nacelle and mount system.",
    testing: GEOMETRY_ONLY,
    findings: `${OWN_PROJECT} It is a geometric model and makes no thrust or efficiency claim.`,
    deliverables: ["Pod assembly CAD", "Engine component models", "Studio model"],
  },
  {
    slug: "fan-in-fin-tail",
    modelSlug: "tail-rotor",
    title: "Fan-in-fin tail",
    summary: "Six-blade variable-pitch tail fan with its spider, links and servo.",
    industry: "aerospace",
    disciplines: ["Mechanical design", "Mechanisms & motion"],
    projectTypes: ["CAD_MODELLING"],
    designation: OWN,
    problem: "Counter main rotor torque with a fan enclosed in the fin.",
    approach: "One sliding spider sets the pitch of all six blades through individual links and bearings.",
    testing: GEOMETRY_ONLY,
    findings: `${OWN_PROJECT} The Studio model holds every named component of the assembly.`,
    deliverables: ["Tail rotor assembly CAD", "Tail gearbox CAD", "Studio model"],
  },
  {
    slug: "phototherapy-unit",
    modelSlug: "phototherapy-unit-assembly",
    title: "Phototherapy unit",
    summary: "Wheeled phototherapy unit with cot tray and overhead lamp.",
    industry: "biomedical",
    disciplines: ["Mechanical design", "Product development"],
    projectTypes: ["BIOMEDICAL", "CAD_MODELLING"],
    designation: OWN,
    problem: "Hold a lamp over a raised-side tray on a frame that can be wheeled to where it is needed.",
    approach: "Base, column, tray and lamp housing are separate bodies, so each can be reviewed and revised alone.",
    testing: GEOMETRY_ONLY,
    findings: `${OWN_PROJECT} It is a design model, not an approved medical device.`,
    deliverables: ["Assembly model", "Portable unit model", "Studio model"],
  },
  {
    slug: "scissor-linkage",
    modelSlug: "scissor-linkage-assembly",
    title: "Scissor linkage",
    summary: "Folding frame of pinned arms that moves as one linkage.",
    industry: "mechanical-manufacturing",
    disciplines: ["Mechanisms & motion", "Mechanical design"],
    projectTypes: ["CAD_MODELLING"],
    designation: OWN,
    problem: "Extend and fold a frame with all of its arms linked.",
    approach: "Paired arms, plates and pins are modelled as fourteen bodies around shared pivots.",
    testing: "Geometry only. No motion study or physical test is published for this project.",
    findings: OWN_PROJECT,
    deliverables: ["Assembly model", "Studio model"],
  },
  {
    slug: "harp",
    modelSlug: "harp-assembly",
    title: "HARP",
    summary: "Hand-worn device: an open cuff with five tubes running to finger caps.",
    industry: "biomedical",
    disciplines: ["Mechanical design", "Product development"],
    projectTypes: ["BIOMEDICAL", "CAD_MODELLING"],
    designation: OWN,
    problem: "Connect a cuff at the wrist to every fingertip without crowding the hand.",
    approach: "An open cuff slips on from the side. Five curved tubes leave a common manifold, one to each finger and the thumb, and end in soft-edged caps.",
    testing: GEOMETRY_ONLY,
    findings: `${OWN_PROJECT} It is a design model, not an approved medical device.`,
    deliverables: ["Assembly model", "Turntable animation", "Studio model"],
  },
  {
    slug: "sod-rod",
    modelSlug: "sod-rod-assembly",
    title: "SOD rod",
    summary: "Slender rod assembly, almost a metre long, with fittings and fasteners.",
    industry: "mechanical-manufacturing",
    disciplines: ["Mechanical design"],
    projectTypes: ["CAD_MODELLING"],
    designation: OWN,
    problem: "Fit every joint and fastener inside a rod under 40 mm across.",
    approach: "The assembly is modelled as 267 separate bodies, including its end fittings and fasteners.",
    testing: GEOMETRY_ONLY,
    findings: OWN_PROJECT,
    deliverables: ["Assembly model", "Studio model"],
  },
  {
    slug: "push-button",
    modelSlug: "panel-push-button",
    title: "Push button",
    summary: "Threaded panel-mount switch with hex body and solder tabs.",
    industry: "mechanical-manufacturing",
    disciplines: ["Product development", "Mechanical design"],
    projectTypes: ["CAD_MODELLING", "PRODUCT_DEVELOPMENT"],
    designation: OWN,
    problem: "Package a panel switch in a body about 15 mm across.",
    approach: "Threads, nut, ring and solder tabs are all modelled.",
    testing: GEOMETRY_ONLY,
    findings: OWN_PROJECT,
    deliverables: ["Component model", "Studio model"],
  },
  {
    slug: "prosthetic-leg",
    modelSlug: null,
    title: "Prosthetic leg",
    summary: "Below-knee prosthesis with a carbon foot and sprung ankle linkage.",
    industry: "biomedical",
    disciplines: ["Mechanical design", "Product development"],
    projectTypes: ["BIOMEDICAL", "CAD_MODELLING"],
    designation: OWN,
    problem: "Return energy through the foot and absorb impact at the ankle, in a slim below-knee leg.",
    approach: "Socket, connector, piston suspension and split sole are separate parts in one assembly, so each can be sized alone.",
    testing: GEOMETRY_ONLY,
    findings: `${OWN_PROJECT} It is a design model, not an approved medical device.`,
    deliverables: ["Assembly model", "Component models", "Renders", "Film"],
  },
  {
    slug: "bicycle",
    modelSlug: null,
    title: "Bicycle",
    summary: "Small-wheel bicycle modelled complete, from frame to chain and spokes.",
    industry: "automotive-transport",
    disciplines: ["Mechanical design", "Product development"],
    projectTypes: ["CAD_MODELLING", "PRODUCT_DEVELOPMENT"],
    designation: OWN,
    problem: "Model a familiar product completely enough to review its proportions, fit and moving parts.",
    approach: "Frame, fork, wheels, drive train and controls are modelled as an assembly, including chain links and spokes.",
    testing: GEOMETRY_ONLY,
    findings: OWN_PROJECT,
    deliverables: ["Assembly model", "Renders", "Film"],
  },
  {
    slug: "handheld-device",
    modelSlug: null,
    title: "Handheld device",
    summary: "Handheld electronic device with its circuit board, sensor tip and moulded case.",
    industry: "biomedical",
    disciplines: ["Product development", "Mechatronics"],
    projectTypes: ["CAD_MODELLING", "PRODUCT_DEVELOPMENT"],
    designation: OWN,
    problem: "Fit a circuit board, controls and a metal sensor tip into a slim case that is comfortable to hold.",
    approach: "The case and electronics are modelled together, so component heights, fixings and cable space are checked as the shape develops.",
    testing: GEOMETRY_ONLY,
    findings: `${OWN_PROJECT} It is a design model, not an approved medical device.`,
    deliverables: ["Case and board model", "Transparent views", "Renders", "Film"],
  },
  {
    slug: "syringe",
    modelSlug: null,
    title: "Syringe",
    summary: "Syringe assembly with barrel, plunger, seal and needle hub.",
    industry: "biomedical",
    disciplines: ["Mechanical design"],
    projectTypes: ["BIOMEDICAL", "CAD_MODELLING"],
    designation: OWN,
    problem: "Show how a simple medical assembly fits and moves, clearly enough for training or a tender.",
    approach: "Each part is modelled separately and animated along its real axis of movement.",
    testing: GEOMETRY_ONLY,
    findings: `${OWN_PROJECT} It is a design model, not an approved medical device.`,
    deliverables: ["Assembly model", "Animation"],
  },
  {
    slug: "natcad-platform",
    modelSlug: null,
    title: "Natcad platform",
    summary: "Our own web platform for 3D review, simulation and client delivery.",
    industry: "mechanical-manufacturing",
    disciplines: ["Software engineering", "UI/UX design"],
    projectTypes: ["SOFTWARE", "PRODUCT_DEVELOPMENT"],
    designation: OWN,
    problem: "Let clients inspect engineering models, follow a project and collect files without installing CAD software.",
    approach: "A web application with accounts and permissions, a browser 3D viewer, a simulation service that runs in the background, and a record of every action.",
    testing: "Automated tests cover access rules, project workflows, geometry processing and the solver, which is checked against textbook solutions.",
    findings: "A Natcadstudios product. This website runs on it.",
    deliverables: ["Web application", "3D Studio", "Simulation service", "Client workspace"],
  },
  {
    slug: "l-bracket",
    modelSlug: "demo-l-bracket",
    title: "Solver study",
    summary: "Synthetic demonstration: a generated bracket, meshed and solved on the platform.",
    industry: "mechanical-manufacturing",
    disciplines: ["Structural analysis"],
    projectTypes: ["SIMULATION", "VALIDATION_TESTING"],
    designation: "SYNTHETIC_DEMO",
    problem: "Show the full structural workflow on a simple part. The geometry was generated by script; it is not a client part.",
    approach: "Mounting leg fixed, load on the free leg, linear elastic aluminium, tetrahedral mesh.",
    testing: "Geometry checks run before the solve. No physical test has been carried out.",
    findings: `Values shown here come from the recorded solver output, never typed in. ${NOT_CERTIFIED}`,
    deliverables: ["STEP model", "Study setup", "Solver log", "PDF report"],
  },
];

/** Synthetic entries published by earlier versions of this seed. Only rows still marked SYNTHETIC_DEMO are deleted. */
const RETIRED_PORTFOLIO = ["gearbox-assembly", "drone-arm", "implement-mount", "heat-sink", "gripper-finger", "cable-tray-bracket", "bone-plate"];
/** Our own projects that changed slug. */
const RENAMED = ["helicopter"];

// ─────────────────────────────────────────────────────────────

const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** The text budget is checked here, so copy cannot quietly grow back. */
function checkBudget() {
  const over: string[] = [];
  const check = (id: string, summary: string, prose: string, ...lists: string[][]) => {
    if (words(summary) > 16) over.push(`${id}: summary has ${words(summary)} words (16)`);
    if (words(prose) > 120) over.push(`${id}: body has ${words(prose)} words (120)`);
    for (const l of lists) if (l.length > 5) over.push(`${id}: list has ${l.length} items (5)`);
  };
  for (const s of SERVICES) check(s.slug, s.summary, s.body, s.deliverables);
  for (const i of INDUSTRIES) check(i.slug, i.summary, i.body, i.useCases, i.simulationTypes, i.workflow);
  for (const p of PORTFOLIO) check(p.slug, p.summary, [p.problem, p.approach, p.testing, p.findings].join(" "), p.deliverables);
  if (over.length) throw new Error(`Copy exceeds the text budget:\n  ${over.join("\n  ")}`);
}

async function main() {
  checkBudget();

  for (const [i, { slug, ...s }] of SERVICES.entries()) {
    const data = { ...s, sortOrder: i };
    await db.service.upsert({ where: { slug }, update: data, create: { slug, ...data } });
  }

  for (const [i, { slug, ...ind }] of INDUSTRIES.entries()) {
    const data = { ...ind, sortOrder: i };
    await db.industry.upsert({ where: { slug }, update: data, create: { slug, ...data } });
  }

  const missing: string[] = [];
  for (const [i, { slug, modelSlug, ...p }] of PORTFOLIO.entries()) {
    const model = modelSlug ? await db.model.findUnique({ where: { slug: modelSlug }, select: { id: true } }) : null;
    if (modelSlug && !model) missing.push(modelSlug);
    const data = { ...p, sortOrder: i };
    await db.portfolioProject.upsert({
      where: { slug },
      update: { ...data, modelId: model?.id ?? undefined },
      create: { slug, ...data, modelId: model?.id ?? null, published: true, publishedAt: new Date() },
    });
  }
  const retired = await db.portfolioProject.deleteMany({ where: { slug: { in: RETIRED_PORTFOLIO }, designation: "SYNTHETIC_DEMO" } });

  await db.portfolioProject.deleteMany({ where: { slug: { in: RENAMED }, designation: OWN } });

  console.log(`Seeded ${SERVICES.length} services, ${INDUSTRIES.length} industries, ${PORTFOLIO.length} portfolio projects.`);
  if (retired.count) console.log(`Removed ${retired.count} retired synthetic portfolio entries.`);
  if (missing.length)
    console.log(`Models missing (${missing.length}): ${missing.join(", ")}. Run engine/scripts/import_models.py and build_demo_assets.py, then this seed again.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
