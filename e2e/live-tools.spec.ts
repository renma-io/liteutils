import { expect, test } from "@playwright/test"

test.use({ serviceWorkers: "block" })

test("a live calculator recomputes without pressing Run", async ({ page }) => {
  await page.goto("/tools/bmi-calculator")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  await page.getByRole("textbox", { name: "Height" }).fill("190")
  await page.getByRole("textbox", { name: "Weight" }).fill("80")
  await expect(page.locator("[data-compute-result]")).toContainText("22.2", { timeout: 10_000 })
})

test("a live text tool recomputes as you type", async ({ page }) => {
  await page.goto("/tools/case-converter")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  await page.getByRole("button", { name: "UPPER CASE" }).click()
  await page.getByRole("textbox", { name: "Text" }).fill("hello world")
  await expect(page.locator("[data-compute-result]")).toContainText("HELLO WORLD", {
    timeout: 10_000,
  })
})
