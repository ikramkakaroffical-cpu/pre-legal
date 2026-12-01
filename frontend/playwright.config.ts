import { defineConfig, devices } from "@playwright/test";

const port = 3100;
// Set E2E_BASE_URL to test an app that is already running instead,
// e.g. the Docker container: E2E_BASE_URL=http://localhost:8000 npm run test:e2e
const externalBaseUrl = process.env.E2E_BASE_URL;

/** Browser checks for Pre-Legal. Run with `npm run test:e2e`. */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts", // a distinct suffix so Vitest doesn't pick these up
  outputDir: "./test-results",
  reporter: "list",
  use: {
    baseURL: externalBaseUrl ?? `http://localhost:${port}`,
    acceptDownloads: true,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: externalBaseUrl
    ? undefined
    : {
        command: `npm run dev -- --port ${port}`,
        url: `http://localhost:${port}`,
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
