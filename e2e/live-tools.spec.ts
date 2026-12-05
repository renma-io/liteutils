import { expect, test } from "@playwright/test"

test.use({ serviceWorkers: "block" })

test("a live calculator recomputes without pressing Run", async ({ page }) => {
  await page.goto("/tools/bmi-calculator")
  await page.getByLabel("Height").fill("190")
  await page.getByLabel("Weight").fill("80")
  await expect(page.getByTestId("tool-result")).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId("tool-result")).toContainText("BMI", { timeout: 10_000 })
})

test("a live text tool recomputes as you type", async ({ page }) => {
  await page.goto("/tools/case-converter")
  await page.getByLabel("Convert to").selectOption("upper")
  await page.locator("#tool-text-input").fill("hello world")
  await expect(page.getByTestId("tool-result")).toContainText("HELLO WORLD", {
    timeout: 10_000,
  })
})
