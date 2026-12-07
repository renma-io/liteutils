import { expect, test } from "@playwright/test"

test.use({ serviceWorkers: "block" })

const KINDS = [
  "metric",
  "stats",
  "table",
  "chart",
  "code",
  "text",
  "diff",
  "json",
  "swatches",
  "list",
  "svg",
  "html",
  "file",
  "notice",
] as const

test("the development gallery renders every block kind with no console errors", async ({
  page,
}) => {
  const errors: Array<string> = []
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`)
  })
  page.on("pageerror", (error) => {
    errors.push(`pageerror: ${error.message}`)
  })

  await page.goto("/dev/blocks")
  await expect(page.locator("h1")).toHaveText("Result block gallery")
  await expect(page.locator("[data-result-blocks]")).toBeVisible()

  const blocks = page.locator("[data-block-kind]")
  await expect(blocks).toHaveCount(17)
  for (const kind of KINDS) {
    await expect(page.locator(`[data-block-kind="${kind}"]`).first()).toBeVisible()
  }

  const charts = page.locator('[data-block-kind="chart"]')
  await expect(charts).toHaveCount(4)
  for (const chart of await charts.all()) {
    await expect(chart.locator("svg")).toBeVisible()
    await expect(chart.locator("table.sr-only")).toBeAttached()
    await expect(chart.locator("figcaption")).not.toBeEmpty()
  }

  await expect(page.locator('[data-block-kind="html"] iframe')).toHaveAttribute("sandbox", "")
  await expect(page.locator('[data-block-kind="file"] img')).toBeVisible()
  await expect(page.locator('[data-block-kind="file"] [data-block-kind]')).toHaveCount(0)

  // The controls are real: copy announces, wrap toggles, JSON switches view.
  const code = page.locator('[data-block-kind="code"]').first()
  await code.getByRole("button", { name: "Copy code" }).click()
  await expect(code.getByRole("button", { name: "Copied" })).toBeVisible()

  const wrap = page.getByRole("switch", { name: "Wrap lines" })
  await expect(wrap).toHaveAttribute("aria-checked", "false")
  await wrap.click()
  await expect(wrap).toHaveAttribute("aria-checked", "true")

  const json = page.locator('[data-block-kind="json"]')
  await json.getByRole("button", { name: "Raw" }).click()
  await expect(json.locator("pre")).toBeVisible()
  await json.getByRole("button", { name: "Tree" }).click()
  await expect(json.locator("pre")).toHaveCount(0)

  // No interactive control inside the gallery is unnamed.
  const unnamed = await page
    .locator("[data-result-blocks] button")
    .evaluateAll(
      (buttons) =>
        buttons.filter(
          (button) =>
            button.offsetParent !== null &&
            (button.getAttribute("aria-label") ?? "").trim().length === 0 &&
            (button.textContent ?? "").trim().length === 0,
        ).length,
    )
  expect(unnamed).toBe(0)

  await page.waitForTimeout(100)
  expect(errors).toEqual([])
})
