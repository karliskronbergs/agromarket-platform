import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;

// Smoke tests against a production build (`npm run build` first). They talk
// to the real Supabase project -- there is no staging database -- so every
// test here only reads: no sign-ups, no listings created, no contact reveals
// (those write to contact_reveals and count against the per-IP limit).
export default defineConfig({
  testDir: "./e2e",
  // *.e2e.ts, not *.spec.ts -- vitest's default include would otherwise
  // pick these files up too.
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: "**/mobile.e2e.ts" },
    {
      name: "mobile",
      // Chromium at the smallest common phone width (Galaxy S8, 360px) -- the
      // width where the sticky listing bar used to truncate the price.
      use: { ...devices["Galaxy S8"] },
      testMatch: "**/mobile.e2e.ts",
    },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/lv`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
