import { defineConfig, devices } from "@playwright/test";

const port = 3100;

/** Browser checks for the Mutual NDA Creator. Run with `npm run test:e2e`. */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts", // a distinct suffix so Vitest doesn't pick these up
  outputDir: "./test-results",
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}`,
    acceptDownloads: true,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `npm run dev -- --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
