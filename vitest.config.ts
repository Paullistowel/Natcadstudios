import { defineConfig } from "vitest/config";
import path from "path";

/**
 * Tests run in Node against the separate `natcad_test` database (schema pushed in tests/global-setup.ts).
 * Override with TEST_DATABASE_URL.
 */
const TEST_DB = process.env.TEST_DATABASE_URL || "postgresql://gawugahpaullistowel@localhost:5432/natcad_test?schema=public";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "server-only": path.resolve(__dirname, "tests/stubs/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    env: { DATABASE_URL: TEST_DB, STORAGE_DIR: "../storage/test", SMTP_HOST: "", FILE_SIGNING_SECRET: "test-secret" },
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
