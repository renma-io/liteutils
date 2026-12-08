import { expect, test, type Page } from "@playwright/test"

test.use({ serviceWorkers: "block" })

const computeReady = async (page: Page): Promise<void> => {
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
}

const metric = (page: Page) =>
  page.locator('[data-compute-result] [data-block-kind="metric"]').first()

test("chmod Calculator converts octal and symbolic modes", async ({ page }) => {
  await page.goto("/tools/chmod-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("rw-r--r--")
  await page.getByRole("textbox", { name: "Permissions" }).fill("755")
  await expect(metric(page)).toContainText("rwxr-xr-x")
  await page.getByRole("textbox", { name: "Permissions" }).fill("rwxr-x---")
  await expect(metric(page)).toContainText("rwxr-x---")
  await expect(page.locator("[data-compute-result]")).toContainText("chmod 750 <path>")
})

test("Browser Info reads the current tab without a third-party request", async ({ page }) => {
  const external: Array<string> = []
  page.on("request", (request) => {
    if (request.url().startsWith("http") && !request.url().startsWith("http://127.0.0.1:4173")) {
      external.push(request.url())
    }
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/browser-info")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Browser Info")
  await expect(metric(page)).toContainText("Browser")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("Viewport")
  await expect(result).toContainText("1440 × 900")
  expect(external).toEqual([])
})
