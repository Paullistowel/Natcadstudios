/**
 * Create (or promote) an administrator for a production deployment.
 *   npx tsx scripts/create-admin.ts admin@yourco.com "Full Name"
 * Prints a one-time activation link; the password is set by the admin through /activate.
 */
import { PrismaClient } from "@prisma/client";
import { createHash, randomBytes } from "crypto";

const db = new PrismaClient();

async function main() {
  const [email, name] = process.argv.slice(2);
  if (!email || !name) {
    console.error('Usage: npx tsx scripts/create-admin.ts <email> "<name>"');
    process.exit(1);
  }
  const user = await db.user.upsert({
    where: { email: email.toLowerCase() },
    update: { role: "ADMIN", active: true },
    create: { email: email.toLowerCase(), name, role: "ADMIN", organisation: "Natcadstudios" },
  });
  const token = randomBytes(32).toString("base64url");
  await db.inviteToken.create({
    data: {
      tokenHash: createHash("sha256").update(token).digest("hex"),
      userId: user.id,
      purpose: "ACTIVATE",
      expiresAt: new Date(Date.now() + 2 * 86400_000),
    },
  });
  console.log(`Admin ${user.email} ready. Activation link (valid 48h):`);
  console.log(`${process.env.APP_URL || "http://localhost:3000"}/activate?token=${token}`);
}

main().finally(() => db.$disconnect());
