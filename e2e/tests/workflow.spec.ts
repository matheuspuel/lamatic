import { createClient } from "@lamatic/sdk"
import { expect, type Page, test } from "@playwright/test"

const apiUrl = process.env.E2E_API_URL!
const uniqueEmail = (name: string) => `${name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`

const signUp = async (page: Page, email: string) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Sign up" }).click()
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password").fill("password123")
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page.getByTestId("user-email")).toHaveText(email)
}

test("create a workflow in the web app and run it with the SDK", async ({ page }) => {
  const email = uniqueEmail("ada")
  await signUp(page, email)
  await expect(page.getByTestId("no-workflows")).toBeVisible()

  // Build a workflow: uppercase, then append "!".
  await page.getByLabel("Name", { exact: true }).fill("Shout")
  await page.getByLabel("Step type").selectOption("uppercase")
  await page.getByRole("button", { name: "Add step" }).click()
  await page.getByLabel("Step type").selectOption("suffix")
  await page.getByLabel("Step value").fill("!")
  await page.getByRole("button", { name: "Add step" }).click()
  await page.getByRole("button", { name: "Create workflow" }).click()

  // We land on the workflow page.
  await expect(page.getByTestId("workflow-name")).toHaveText("Shout")
  const workflowId = (await page.getByTestId("workflow-id").textContent())!.trim()
  const workflowUrl = page.url()

  // Create an API token (shown only once).
  await page.getByRole("navigation").getByRole("link", { name: "API tokens" }).click()
  await page.getByLabel("Token name").fill("e2e")
  await page.getByRole("button", { name: "Create token" }).click()
  const apiKey = (await page.getByTestId("new-token").textContent())!.trim()
  expect(apiKey).toMatch(/^lmt_/)

  // Run the workflow through the SDK, like a customer would.
  const lamatic = createClient({ apiKey, baseUrl: apiUrl })
  try {
    const run = await lamatic.workflows.run(workflowId, { text: "hello world" })
    expect(run.output).toBe("HELLO WORLD!")
  } finally {
    await lamatic.dispose()
  }

  // The run shows up in the web app.
  await page.goto(workflowUrl)
  await expect(page.getByTestId("run-output").first()).toHaveText("HELLO WORLD!")

  // Sessions survive a reload; logging out returns to the login page.
  await page.reload()
  await expect(page.getByTestId("user-email")).toHaveText(email)
  await page.getByRole("button", { name: "Log out" }).click()
  await expect(page.getByLabel("Email")).toBeVisible()

  // Another user sees none of it.
  await signUp(page, uniqueEmail("bob"))
  await expect(page.getByTestId("no-workflows")).toBeVisible()
})

test("shows an error for invalid credentials", async ({ page }) => {
  await page.goto("/")
  await page.getByLabel("Email").fill(uniqueEmail("nobody"))
  await page.getByLabel("Password").fill("wrong-password")
  await page.locator("form").getByRole("button", { name: "Log in" }).click()
  await expect(page.getByRole("alert")).toHaveText("Invalid email or password")
})
