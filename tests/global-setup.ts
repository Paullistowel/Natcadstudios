import { execSync } from "child_process";
import path from "path";

/** Sync the Prisma schema into the test database before any test runs. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL || "postgresql://gawugahpaullistowel@localhost:5432/natcad_test?schema=public";
  if (!/natcad_test/.test(url) && !process.env.ALLOW_NON_TEST_DB) throw new Error(`Refusing to push schema to non-test database: ${url}`);
  execSync("npx prisma db push --skip-generate --accept-data-loss", {
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
