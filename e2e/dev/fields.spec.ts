import { expect, test, type Page } from "@playwright/test"

test.use({ serviceWorkers: "block" })

const TYPES = ["number", "text", "choice", "toggle", "color", "date", "list"] as const

/**
 * Reach a control with the keyboard only. The sidebar and page chrome are in
 * the tab order, so cycle until the target owns focus rather than using a
 * pointer or `.focus()`.
 */
const tabTo = async (page: Page, locator: ReturnType<Page["locator"]>): Promise<void> => {
  for (let count = 0; count < 400; count += 1) {
    if (
      await locator.evaluate((element) => element === document.activeElement).catch(() => false)
    ) {
      return
    }
    await page.keyboard.press("Tab")
  }
  throw new Error("The target control was not reached with the Tab key.")
}

test("the development field gallery shows every type and its issue state", async ({ page }) => {
  const errors: Array<string> = []
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`)
  })
  page.on("pageerror", (error) => {
    errors.push(`pageerror: ${error.message}`)
  })

  await page.goto("/dev/fields")
  await expect(page.locator("h1")).toHaveText("Field gallery")
  await expect(page.locator("[data-field-gallery]")).toBeVisible()

  for (const type of TYPES) {
    await expect(page.locator(`[data-field-type="${type}"]`).first()).toBeVisible()
  }

  const issueDemo = page.locator("[data-field-issue-demo]")
  await expect(issueDemo).toBeVisible()
  for (const type of TYPES) {
    await expect(issueDemo.locator(`[data-field-type="${type}"]`).first()).toBeVisible()
  }

  const invalid = issueDemo.locator('[aria-invalid="true"]')
  expect(await invalid.count()).toBeGreaterThanOrEqual(7)
  const alerts = issueDemo.getByRole("alert")
  expect(await alerts.count()).toBeGreaterThanOrEqual(7)
  await expect(issueDemo).toContainText("Enter a number of at most 10.")
  await expect(issueDemo).toContainText("Shorten this title to 12 characters or fewer.")
  await expect(issueDemo).toContainText("Choose one of the listed options.")
  await expect(issueDemo).toContainText("This switch is locked by the selected preset.")
  await expect(issueDemo).toContainText("Enter a valid CSS color.")
  await expect(issueDemo).toContainText("Enter a date as YYYY-MM-DD.")

  // The controls are real: type, then add a row without a pointer.
  const live = page.locator("[data-field-live]")
  await expect(live).toBeVisible()

  await tabTo(page, live.getByRole("textbox", { name: "Quantity" }).first())
  await page.keyboard.press("ControlOrMeta+A")
  await page.keyboard.type("24")
  await expect(live.getByRole("textbox", { name: "Quantity" }).first()).toHaveValue("24")

  await tabTo(page, live.getByRole("slider", { name: "Quality" }))
  await page.keyboard.press("End")
  await expect(live.getByRole("slider", { name: "Quality" })).toHaveValue("100")

  await tabTo(page, live.getByRole("button", { name: "Clean", exact: true }))
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Space")
  await expect(live.getByRole("button", { name: "Sort", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  )

  await tabTo(page, live.getByRole("combobox", { name: "Output format" }))
  await page.keyboard.press("Enter")
  await expect(page.getByRole("listbox")).toBeVisible()
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(live.getByRole("combobox", { name: "Output format" })).toContainText("CSV")

  await tabTo(page, live.getByRole("switch", { name: "Trim leading spaces" }))
  await page.keyboard.press("Space")
  await expect(live.getByRole("switch", { name: "Trim leading spaces" })).toHaveAttribute(
    "aria-checked",
    "false",
  )

  await tabTo(page, live.getByRole("textbox", { name: "Ink hex value" }))
  await page.keyboard.press("ControlOrMeta+A")
  await page.keyboard.type("#ff0000")
  await expect(live.getByRole("textbox", { name: "Ink hex value" })).toHaveValue("#ff0000")

  await tabTo(page, live.getByRole("textbox", { name: "Start date" }))
  await page.keyboard.press("ControlOrMeta+A")
  await page.keyboard.type("2026-12-31")
  await page.keyboard.press("Enter")
  await expect(page.locator("[data-field-state]")).toContainText('"start": "2026-12-31"')

  await tabTo(page, live.getByRole("textbox", { name: "Description" }))
  await page.keyboard.press("ControlOrMeta+A")
  await page.keyboard.type("Keyboard row")
  await expect(live.getByRole("textbox", { name: "Description" })).toHaveValue("Keyboard row")

  await tabTo(page, live.getByRole("button", { name: "Add line" }))
  await page.keyboard.press("Enter")
  await expect(live.locator("[data-list-row]")).toHaveCount(2)

  await tabTo(page, live.getByRole("button", { name: "Reorder Line 1" }))
  await page.keyboard.press("Enter")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(
    live.locator("[data-list-row]").nth(0).getByRole("textbox", { name: "Description" }),
  ).toHaveValue("")
  await expect(
    live.locator("[data-list-row]").nth(1).getByRole("textbox", { name: "Description" }),
  ).toHaveValue("Keyboard row")
  await expect(live.getByRole("button", { name: "Reorder Line 2" })).toBeFocused()

  await page.waitForTimeout(100)
  expect(errors).toEqual([])
})
