import { existsSync } from "node:fs"
import { defineConfig, devices } from "@playwright/test"

// Some sandboxes keep extra Chromium libraries outside the default loader
// path. Opt in with PLAYWRIGHT_CHROMIUM_LIBS; CI images with Playwright's own
// dependencies do not need this.
const extraChromiumLibs = process.env["PLAYWRIGHT_CHROMIUM_LIBS"]
if (extraChromiumLibs !== undefined && existsSync(extraChromiumLibs)) {
  process.env["LD_LIBRARY_PATH"] =
    process.env["LD_LIBRARY_PATH"] === undefined
      ? extraChromiumLibs
      : `${extraChromiumLibs}:${process.env["LD_LIBRARY_PATH"]}`
}

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    viewport: { width: 1440, height: 1000 },
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /dev\//,
      use: {
        ...devices["Desktop Chrome"],
        channel: "chromium",
        permissions: ["microphone"],
        launchOptions: {
          args: [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
          ],
        },
      },
    },
    {
      // Native result renderers: the gallery route exists only under vite dev.
      name: "dev",
      testMatch: /dev\/.*\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        channel: "chromium",
        baseURL: "http://127.0.0.1:4174",
        permissions: ["microphone"],
        launchOptions: {
          args: [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
          ],
        },
      },
    },
  ],
  webServer: [
    {
      command:
        "pnpm --filter @liteutils/web build --mode e2e && pnpm --filter @liteutils/web exec vite preview --port 4173 --host 127.0.0.1 --strictPort",
      url: "http://127.0.0.1:4173",
      // Always build and serve this run's e2e-mode output. Reusing a preview
      // left by an earlier production build hides stale-HTML regressions.
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      command: "pnpm --filter @liteutils/web exec vite --port 4174 --strictPort --host 127.0.0.1",
      url: "http://127.0.0.1:4174",
      reuseExistingServer: true,
      timeout: 120_000,
      stdout: "pipe",
      stderr: "pipe",
    },
  ],
})
