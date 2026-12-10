import { defineConfig } from "vitest/config";

// Plain Node tests for the Worker API, with Google Sheets and Calendar calls mocked.
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
