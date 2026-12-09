import { defineConfig, devices } from "@playwright/test"
import { fileURLToPath } from "node:url"

/**
 * End-to-end tests for the web client.
 *
 * By default Playwright starts the whole stack locally with `alchemy dev`
 * (Api Worker on :1337 with a local D1, Web on :5173). State is kept on disk
 * (`ALCHEMY_LOCAL_STATE=1`), so no Cloudflare account or credentials are
 * needed.
 *
 * Set `E2E_BASE_URL` and `E2E_API_URL` to run against a deployed stage.
 */
const external = process.env.E2E_BASE_URL !== undefined
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:5173"
process.env.E2E_API_URL ??= "http://localhost:1337"

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "off",
    screenshot: "only-on-failure"
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Lets environments with a preinstalled Chromium skip `playwright install`.
        ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
          ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } }
          : {})
      }
    }
  ],
  ...(external ? {} : {
    webServer: {
      command: "pnpm exec alchemy dev --stage e2e --no-input",
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      url: baseURL,
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
      stdout: "pipe",
      env: {
        ALCHEMY_LOCAL_STATE: "1",
        ALCHEMY_TELEMETRY_DISABLED: "1",
        // Local dev never calls the Cloudflare API; Alchemy only needs an id.
        CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID ?? "00000000000000000000000000000000"
      }
    }
  })
})
