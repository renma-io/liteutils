import { expect, test, type Page } from "@playwright/test"

test.use({ serviceWorkers: "block" })

const computeReady = async (page: Page): Promise<void> => {
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
}

const metric = (page: Page) =>
  page.locator('[data-compute-result] [data-block-kind="metric"]').first()

const result = (page: Page) => page.locator("[data-compute-result]")

test("Add / Subtract Days moves the default date by a month", async ({ page }) => {
  await page.goto("/tools/add-days")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Add / Subtract Days")
  await expect(metric(page)).toContainText("2026-01-31")
  await page.getByRole("textbox", { name: "Amount" }).fill("1")
  await page.getByRole("button", { name: "Months" }).click()
  await expect(metric(page)).toContainText("2026-02-01")
  await expect(result(page)).toContainText("Month ends are clamped.")
})

test("Percentage Change reports an increase from two values", async ({ page }) => {
  await page.goto("/tools/percentage-change")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Percentage Change")
  await expect(metric(page)).toContainText("25%")
  await page.getByRole("textbox", { name: "From" }).fill("50")
  await expect(metric(page)).toContainText("100%")
  await expect(result(page)).toContainText("increase")
})

test("World Clock shows twelve city clocks for one moment", async ({ page }) => {
  await page.goto("/tools/world-clock")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("World Clock")
  await expect(metric(page)).toContainText("2026-01-15 15:00")
  const table = page.locator('[data-compute-result] [data-block-kind="table"]')
  await expect(table).toContainText("Los Angeles")
  await expect(table).toContainText("Sydney")
  await page.getByRole("textbox", { name: "Time" }).fill("12:00")
  await expect(table).toContainText("2026-01-15 12:00")
})

test("Average Calculator switches between simple and weighted means", async ({ page }) => {
  await page.goto("/tools/average-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("25")
  await page.getByRole("button", { name: "Weighted average" }).click()
  await expect(metric(page)).toContainText("90")
  await expect(page.locator("h1")).toHaveText("Average Calculator")
})

test("Bytes Converter changes a binary unit into a decimal one", async ({ page }) => {
  await page.goto("/tools/bytes-converter")
  await computeReady(page)
  await expect(metric(page)).toContainText("1,048,576 B")
  await page.getByRole("textbox", { name: "Amount" }).fill("1")
  await page.getByRole("combobox", { name: "Unit" }).click()
  await page.getByRole("option", { name: "Gigabytes (GB)" }).click()
  await expect(metric(page)).toContainText("1,000,000,000 B")
})

test("CAGR Calculator finds the annual rate over a longer period", async ({ page }) => {
  await page.goto("/tools/cagr-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("14.8698%")
  await page.getByRole("textbox", { name: "Years" }).fill("10")
  await expect(metric(page)).toContainText("7.1773%")
})

test("Calorie Calculator changes the daily total with activity", async ({ page }) => {
  await page.goto("/tools/calorie-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("2,556 kcal")
  await page.getByRole("combobox", { name: "Activity" }).click()
  await page.getByRole("option", { name: "Sedentary" }).click()
  await expect(metric(page)).toContainText("1,979 kcal")
})

test("Discount Calculator adds tax after the discount", async ({ page }) => {
  await page.goto("/tools/discount-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("$90.00")
  await page.getByRole("textbox", { name: "Tax after discount" }).fill("10")
  await expect(metric(page)).toContainText("$99.00")
})

test("Electricity Cost Calculator scales with the kWh rate", async ({ page }) => {
  await page.goto("/tools/electricity-cost-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("$4.50")
  await page.getByRole("textbox", { name: "Electricity rate" }).fill("0.30")
  await expect(metric(page)).toContainText("$9.00")
})

test("Exponent and Root Calculator raises a new power", async ({ page }) => {
  await page.goto("/tools/exponent-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("1,024")
  await page.getByRole("textbox", { name: "Exponent" }).fill("5")
  await expect(metric(page)).toContainText("32")
})

test("Factorial Calculator returns an exact factorial", async ({ page }) => {
  await page.goto("/tools/factorial-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("3,628,800")
  await page.getByRole("textbox", { name: "n", exact: true }).fill("5")
  await expect(metric(page)).toContainText("120")
  await expect(page.locator('[data-compute-result] [data-block-kind="code"]')).toContainText("120")
})

test("Fraction Calculator keeps an exact rational product", async ({ page }) => {
  await page.goto("/tools/fraction-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("5/4")
  await page.getByRole("button", { name: "Multiply" }).click()
  await page.getByRole("textbox", { name: "First value" }).fill("2/3")
  await page.getByRole("textbox", { name: "Second value" }).fill("3/4")
  await expect(metric(page)).toContainText("1/2")
  await expect(result(page)).toContainText("Rational arithmetic")
})

test("Freelance Rate Calculator lowers the rate with more billable hours", async ({ page }) => {
  await page.goto("/tools/freelance-rate-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("$127.54")
  await page.getByRole("textbox", { name: "Billable hours a week" }).fill("40")
  await expect(metric(page)).toContainText("$79.71")
})

test("Fuel Cost Calculator doubles the distance for a one-way change", async ({ page }) => {
  await page.goto("/tools/fuel-cost-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("$23.33")
  await page.getByRole("textbox", { name: "Distance" }).first().fill("400")
  await expect(metric(page)).toContainText("$46.67")
})

test("GCD and LCM Calculator updates both values from a list", async ({ page }) => {
  await page.goto("/tools/gcd-lcm")
  await computeReady(page)
  await expect(metric(page)).toContainText("6")
  await page.getByRole("textbox", { name: "Numbers" }).fill("8, 12, 16")
  await expect(metric(page)).toContainText("4")
  await expect(result(page)).toContainText("48")
})

test("Inflation Calculator projects a longer period", async ({ page }) => {
  await page.goto("/tools/inflation-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("$134.39")
  await page.getByRole("textbox", { name: "Years" }).fill("20")
  await expect(metric(page)).toContainText("$180.61")
})

test("Logarithm Calculator switches to base two", async ({ page }) => {
  await page.goto("/tools/logarithm-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("3")
  await page.getByRole("button", { name: "Base 2" }).click()
  await page.getByRole("textbox", { name: "Value" }).fill("1024")
  await expect(metric(page)).toContainText("10")
})

test("Modulo Calculator shows both remainder conventions", async ({ page }) => {
  await page.goto("/tools/modulo-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("1")
  await page.getByRole("textbox", { name: "Dividend" }).fill("-10")
  await expect(metric(page)).toContainText("-1")
  await page.getByRole("button", { name: "Floored (mathematical mod)" }).click()
  await expect(metric(page)).toContainText("2")
})

test("Prime Number Checker factors a composite number", async ({ page }) => {
  await page.goto("/tools/prime-checker")
  await computeReady(page)
  await expect(metric(page)).toContainText("97")
  await page.getByRole("textbox", { name: "Number" }).fill("91")
  await expect(metric(page)).toContainText("91")
  await expect(result(page)).toContainText("7 × 13")
  await expect(result(page)).not.toContainText("tone")
})

test("Quadratic Equation Solver finds two real roots", async ({ page }) => {
  await page.goto("/tools/quadratic-solver")
  await computeReady(page)
  await expect(metric(page)).toContainText("2, 3")
  await page.getByRole("textbox", { name: "b", exact: true }).fill("0")
  await page.getByRole("textbox", { name: "c", exact: true }).fill("-9")
  await expect(metric(page)).toContainText("-3, 3")
})

test("Scientific Calculator evaluates a trigonometry expression", async ({ page }) => {
  await page.goto("/tools/scientific-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("14")
  await page.getByRole("textbox", { name: "Expression" }).fill("sin(90)")
  await expect(metric(page)).toContainText("1")
  await page.getByRole("textbox", { name: "Expression" }).fill("1 / 0")
  await expect(page.locator('[data-compute-result] [data-block-kind="notice"]')).toContainText(
    "Division by zero",
  )
})

test("Scientific Calculator Pro evaluates lines with variables", async ({ page }) => {
  await page.goto("/tools/scientific-calculator-pro")
  await computeReady(page)
  await expect(metric(page)).toContainText("14")
  await page.getByRole("textbox", { name: "Expressions" }).fill("x + y\nx * y")
  await page.getByRole("textbox", { name: "Variables" }).fill("x = 5, y = 2")
  await expect(metric(page)).toContainText("7")
  await expect(page.locator('[data-compute-result] [data-block-kind="table"]')).toContainText("10")
})

test("Simple Interest Calculator adds interest at the chosen rate", async ({ page }) => {
  await page.goto("/tools/simple-interest")
  await computeReady(page)
  await expect(metric(page)).toContainText("$1,500.00")
  await page.getByRole("textbox", { name: "Annual rate" }).fill("10")
  await expect(metric(page)).toContainText("$3,000.00")
})

test("SIP Calculator shows the invested amount at a zero return", async ({ page }) => {
  await page.goto("/tools/sip-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("$1,161,695.38")
  await page.getByRole("textbox", { name: "Expected return" }).fill("0")
  await expect(metric(page)).toContainText("$600,000.00")
})

test("Time Calculator adds a new duration", async ({ page }) => {
  await page.goto("/tools/time-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("2:15:00")
  await page.getByRole("textbox", { name: "First time" }).fill("2:00:00")
  await expect(metric(page)).toContainText("2:45:00")
})

const BATCH_11_PAGES = [
  ["add-days", "Add / Subtract Days"],
  ["percentage-change", "Percentage Change"],
  ["world-clock", "World Clock"],
  ["average-calculator", "Average Calculator"],
  ["weighted-average", "Weighted Average"],
  ["bytes-converter", "Bytes Converter"],
  ["cagr-calculator", "CAGR Calculator"],
  ["rule-of-72", "Rule of 72"],
  ["calorie-calculator", "Calorie Calculator (TDEE)"],
  ["discount-calculator", "Discount Calculator"],
  ["electricity-cost-calculator", "Electricity Cost Calculator"],
  ["exponent-calculator", "Exponent & Root Calculator"],
  ["factorial-calculator", "Factorial Calculator"],
  ["fraction-calculator", "Fraction Calculator"],
  ["freelance-rate-calculator", "Freelance Rate Calculator"],
  ["fuel-cost-calculator", "Fuel Cost Calculator"],
  ["gcd-lcm", "GCD & LCM Calculator"],
  ["inflation-calculator", "Inflation Calculator"],
  ["logarithm-calculator", "Logarithm Calculator"],
  ["modulo-calculator", "Modulo Calculator"],
  ["prime-checker", "Prime Number Checker"],
  ["quadratic-solver", "Quadratic Equation Solver"],
  ["scientific-calculator", "Scientific Calculator"],
  ["scientific-calculator-pro", "Scientific Calculator Pro"],
  ["simple-interest", "Simple Interest"],
  ["sip-calculator", "SIP Calculator"],
  ["time-calculator", "Time Calculator"],
] as const

test("every Batch 11 page keeps the shell contract at 1440 and 390", async ({ page }) => {
  test.setTimeout(360_000)
  for (const width of [1440, 390] as const) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
    for (const [slug, name] of BATCH_11_PAGES) {
      await page.goto(`/tools/${slug}`)
      await expect(page.locator("h1"), slug).toHaveText(name)
      const workspace = page.getByTestId("tool-workspace")
      await expect(workspace, slug).toBeVisible()
      const body = await page.locator("body").innerText()
      expect(body.match(/nothing uploaded/g) ?? [], slug).toHaveLength(1)
      expect(body, slug).not.toContain("LOCAL · 0 REQUESTS")
      expect(body, slug).not.toContain("Press Run")
      await expect(page.locator(".tool-stamp"), slug).toHaveCount(0)

      if (width === 1440) {
        const box = await workspace.boundingBox()
        expect(box?.y ?? Number.POSITIVE_INFINITY, slug).toBeLessThanOrEqual(120)
      } else {
        await computeReady(page)
        const block = page.locator("[data-compute-result] [data-block-kind]").first()
        await expect(block, slug).toBeVisible()
        const box = await block.boundingBox()
        expect(box, slug).not.toBeNull()
        expect(box?.y ?? Number.POSITIVE_INFINITY, slug).toBeGreaterThanOrEqual(0)
        expect((box?.y ?? 0) + (box?.height ?? 0), slug).toBeLessThanOrEqual(844)
      }

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(overflow, `${slug} overflows horizontally at ${width}px`).toBeLessThanOrEqual(1)

      const unnamedButtons = await page.locator("button").evaluateAll((buttons) =>
        buttons
          .filter((button) => button.offsetParent !== null)
          .filter(
            (button) =>
              (button.getAttribute("aria-label") ?? "").trim().length === 0 &&
              (button.textContent ?? "").trim().length === 0,
          )
          .map((button) => button.outerHTML.slice(0, 120)),
      )
      expect(unnamedButtons, `${slug} has unnamed buttons at ${width}px`).toEqual([])

      const unlabelledControls = await page
        .locator("input:visible, select:visible, textarea:visible")
        .evaluateAll((controls) =>
          controls
            .filter((control) => {
              if (!(control instanceof HTMLInputElement)) return true
              return !["hidden", "button", "submit", "reset"].includes(control.type)
            })
            .filter((control) => {
              if (
                (control.getAttribute("aria-hidden") ?? "") === "true" ||
                (control instanceof HTMLElement && control.tabIndex < 0)
              ) {
                return false
              }
              const labels =
                control instanceof HTMLInputElement ||
                control instanceof HTMLSelectElement ||
                control instanceof HTMLTextAreaElement
                  ? (control.labels?.length ?? 0)
                  : 0
              return (
                (control.getAttribute("aria-label") ?? "").trim().length === 0 &&
                (control.getAttribute("aria-labelledby") ?? "").trim().length === 0 &&
                labels === 0
              )
            })
            .map((control) => control.outerHTML.slice(0, 120)),
        )
      expect(unlabelledControls, `${slug} has unlabelled controls at ${width}px`).toEqual([])
    }
  }
})
