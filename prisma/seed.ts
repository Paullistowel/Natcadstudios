/**
 * Base seed: development accounts + material library.
 * Content (services, industries, portfolio) is seeded by prisma/seed-content.ts.
 * Demonstration models/simulations are produced by the engine: `engine/scripts/build_demo_assets.py`.
 *
 * Dev passwords come from SEED_PASSWORD (default below) — change before any shared deployment.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();
const PASSWORD = process.env.SEED_PASSWORD || "natcad-dev-password";

// Typical room-temperature handbook values (MatWeb / ASM handbook ranges). Indicative only —
// projects must use supplier-certified data for design sign-off.
const MATERIALS = [
  { name: "Aluminium 6061-T6", category: "METAL", youngsModulusMpa: 68900, poissonRatio: 0.33, densityKgM3: 2700, yieldStrengthMpa: 276, ultimateStrengthMpa: 310, thermalConductivity: 167 },
  { name: "Aluminium 7075-T6", category: "METAL", youngsModulusMpa: 71700, poissonRatio: 0.33, densityKgM3: 2810, yieldStrengthMpa: 503, ultimateStrengthMpa: 572, thermalConductivity: 130 },
  { name: "Structural steel S355", category: "METAL", youngsModulusMpa: 210000, poissonRatio: 0.3, densityKgM3: 7850, yieldStrengthMpa: 355, ultimateStrengthMpa: 510, thermalConductivity: 50 },
  { name: "Stainless steel 316L", category: "METAL", youngsModulusMpa: 193000, poissonRatio: 0.3, densityKgM3: 8000, yieldStrengthMpa: 170, ultimateStrengthMpa: 485, thermalConductivity: 16.3 },
  { name: "Titanium Ti-6Al-4V", category: "METAL", youngsModulusMpa: 113800, poissonRatio: 0.342, densityKgM3: 4430, yieldStrengthMpa: 880, ultimateStrengthMpa: 950, thermalConductivity: 6.7 },
  { name: "ABS (injection grade)", category: "POLYMER", youngsModulusMpa: 2200, poissonRatio: 0.35, densityKgM3: 1050, yieldStrengthMpa: 40, ultimateStrengthMpa: 44, thermalConductivity: 0.17 },
  { name: "Nylon PA12 (SLS)", category: "POLYMER", youngsModulusMpa: 1650, poissonRatio: 0.39, densityKgM3: 1010, yieldStrengthMpa: 48, ultimateStrengthMpa: 48, thermalConductivity: 0.22 },
  { name: "PEEK (unfilled)", category: "POLYMER", youngsModulusMpa: 3600, poissonRatio: 0.38, densityKgM3: 1300, yieldStrengthMpa: 97, ultimateStrengthMpa: 100, thermalConductivity: 0.25 },
];

async function main() {
  const hash = await bcrypt.hash(PASSWORD, 12);
  const users = [
    { email: "admin@natcadstudios.local", name: "Studio Admin", role: "ADMIN" as const, organisation: "Natcadstudios" },
    { email: "engineer@natcadstudios.local", name: "Lead Engineer", role: "ENGINEER" as const, organisation: "Natcadstudios" },
    { email: "engineer2@natcadstudios.local", name: "Simulation Engineer", role: "ENGINEER" as const, organisation: "Natcadstudios" },
    { email: "client@example.com", name: "Demo Client", role: "CLIENT" as const, organisation: "Example Agritech Ltd (demo account)" },
    { email: "client2@example.com", name: "Other Client", role: "CLIENT" as const, organisation: "Unrelated Co (demo account)" },
  ];
  for (const u of users) {
    await db.user.upsert({ where: { email: u.email }, update: {}, create: { ...u, passwordHash: hash } });
  }
  for (const m of MATERIALS) {
    await db.material.upsert({
      where: { name: m.name },
      update: m,
      create: { ...m, source: "Typical handbook values (MatWeb / ASM ranges) — indicative, not certified" },
    });
  }
  console.log(`Seeded ${users.length} users (password: ${PASSWORD}) and ${MATERIALS.length} materials.`);
}

main().finally(() => db.$disconnect());
