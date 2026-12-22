import { defineConfig, devices } from "@playwright/test";
import { testDbUrl } from "./tests/env";

/**
 * E2E na osobnej bazie (TEST_DATABASE_URL) i osobnym serwerze produkcyjnym (port 3100).
 * Wymaga wcześniejszego `npm run build`. Baza jest czyszczona i ładowana seedem w global-setup.
 */
const PORT = 3100;
const BASE = `http://localhost:${PORT}`;
const db = testDbUrl();

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: BASE,
    trace: "off",
    screenshot: "only-on-failure",
    locale: "pl-PL",
    timezoneId: "Europe/Warsaw",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } },
      testIgnore: /mobile\.spec/,
    },
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      },
      testMatch: /mobile\.spec/,
    },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `${BASE}/logowanie`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { DATABASE_URL: db, APP_URL: BASE, NODE_ENV: "production", E2E: "1" },
  },
});
