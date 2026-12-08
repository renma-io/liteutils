import { expect, test, type Locator, type Page } from "@playwright/test"

test.use({ serviceWorkers: "block" })

const pipelineActivations = async (page: Page): Promise<number> =>
  page.evaluate(() => {
    const audit = window as Window & { __liteutilsPipelineActivations?: number }
    return audit.__liteutilsPipelineActivations ?? 0
  })

const downloadBytes = async (download: import("@playwright/test").Download): Promise<Buffer> => {
  const stream = await download.createReadStream()
  if (stream === null) throw new Error("The download did not expose a stream.")
  const chunks: Array<Buffer> = []
  for await (const chunk of stream) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks)
}

const waitForReady = async (page: Page): Promise<void> => {
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
}

test("compound interest is prerendered with its default metric", async ({ page, request }) => {
  const response = await request.get("/tools/compound-interest")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("Balance after 20 years")
  expect(html).toContain("$144,572.72")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/compound-interest")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Compound Interest")
  const metric = page.locator('[data-compute-result] [data-block-kind="metric"]')
  await expect(metric).toContainText("$144,572.72")

  // Replacing the legacy host must keep recording the visit for Recent.
  await expect(
    page.getByTestId("sidebar-recent").locator('[data-sidebar-recent="compound-interest"]'),
  ).toBeVisible()

  const workspace = page.getByTestId("tool-workspace")
  const box = await workspace.boundingBox()
  expect(box?.y ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(120)

  const body = await page.locator("body").innerText()
  expect(body.match(/nothing uploaded/g) ?? []).toHaveLength(1)
  expect(body).not.toContain("LOCAL · 0 REQUESTS")
  expect(body).not.toContain("Press Run")
  await expect(page.locator(".tool-workbench")).toHaveCount(0)
  await expect(page.locator(".tool-stamp")).toHaveCount(0)
  expect(await pipelineActivations(page)).toBe(0)
})

test("at 390 px the first compute block is fully visible without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tools/compound-interest")
  await waitForReady(page)

  const metric = page.locator('[data-compute-result] [data-block-kind="metric"]')
  await expect(metric).toBeVisible()
  const box = await metric.boundingBox()
  expect(box).not.toBeNull()
  expect(box?.y ?? Number.POSITIVE_INFINITY).toBeGreaterThanOrEqual(0)
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844)
})

test("changing a field recomputes locally, updates the URL and never touches the network", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/compound-interest")
  await waitForReady(page)

  const rate = page.getByRole("textbox", { name: "Annual interest rate" })
  const metric = page.locator('[data-compute-result] [data-block-kind="metric"]')
  await expect(metric).toContainText("$144,572.72")

  const requests: Array<string> = []
  page.on("request", (request) => {
    // The shell can still fetch its favicon and a deferred PWA helper script
    // independently of the host; a field change must not issue a request of
    // its own.
    if (request.url().endsWith("/favicon.svg")) return
    if (request.resourceType() === "script") return
    requests.push(request.url())
  })

  await rate.fill("8")

  await expect(rate).toHaveValue("8")
  await expect(metric).not.toContainText("$144,572.72")
  await expect(page).toHaveURL(/\/tools\/compound-interest\/?\?rate=8$/)
  await expect(metric).toHaveAttribute("data-block-kind", "metric")
  expect(requests).toEqual([])
  expect(await pipelineActivations(page)).toBe(0)

  // A direct URL load applies the safe field before the visitor changes it.
  await page.goto("/tools/compound-interest?rate=8")
  await waitForReady(page)
  await expect(page.getByRole("textbox", { name: "Annual interest rate" })).toHaveValue("8")
  await expect(page.locator('[data-compute-result] [data-block-kind="metric"]')).not.toContainText(
    "$144,572.72",
  )
})

test("saving the computed result puts its text on the Desk", async ({ page }) => {
  await page.goto("/tools/compound-interest")
  await waitForReady(page)

  await page.getByTestId("compute-save-to-desk").click()
  await expect(page.getByText("Saved 1 file to the Desk.")).toBeVisible()

  await page.goto("/desk")
  await expect(
    page.locator(".desk-card", { hasText: "compound-interest-result.txt" }),
  ).toBeVisible()
})

test("an invalid field keeps the last result, dims it and explains the fix", async ({ page }) => {
  await page.goto("/tools/compound-interest")
  await waitForReady(page)
  const metric = page.locator('[data-compute-result] [data-block-kind="metric"]')
  await expect(metric).toContainText("$144,572.72")

  // The kit number field clamps a typed value into min/max, so clearing it is
  // the natural invalid state a visitor can reach.
  await page.getByRole("textbox", { name: "Time" }).fill("")

  await expect(page.getByTestId("status-line")).toContainText("Fix the highlighted field")
  const result = page.locator("[data-compute-result]")
  await expect(result).toHaveAttribute("data-stale", "true")
  await expect(metric).toContainText("$144,572.72")
  await expect(page.locator('[data-field-path="years"] [aria-invalid="true"]')).toHaveCount(1)

  await page.getByRole("textbox", { name: "Time" }).fill("10")

  await expect(page.getByTestId("status-line")).toContainText("Updated")
  await expect(result).toHaveAttribute("data-stale", "false")
  await expect(metric).not.toContainText("$144,572.72")
})

interface TextToolCase {
  readonly slug: string
  readonly name: string
  readonly change: (page: Page) => Promise<void>
  readonly expected: string
  readonly check?: (result: Locator) => Promise<void>
}

const textToolCases: ReadonlyArray<TextToolCase> = [
  {
    slug: "case-converter",
    name: "Case Converter",
    change: async (page) => {
      await page.getByRole("button", { name: "UPPER CASE" }).click()
    },
    expected: "THE QUIET FOX WRITES A SMALL NOTE",
  },
  {
    slug: "find-replace",
    name: "Find & Replace",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Replace with" }).fill("wolf")
    },
    expected: "The wolf sat on the mat while the wolf watched.",
  },
  {
    slug: "remove-duplicate-lines",
    name: "Remove Duplicate Lines",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Lines" }).fill("A\na")
      await page.getByRole("switch", { name: "Ignore case" }).click()
    },
    expected: "A",
    check: async (result) => {
      await expect(result.locator('[data-block-kind="code"] code')).toHaveText(["A"])
    },
  },
  {
    slug: "sort-lines",
    name: "Sort Lines",
    change: async (page) => {
      await page.getByRole("button", { name: "Descending" }).click()
    },
    expected: "pear",
    check: async (result) => {
      await expect(result.locator('[data-block-kind="code"] code')).toHaveText([
        "pear",
        "cherry",
        "banana",
        "apple",
      ])
    },
  },
  {
    slug: "text-cleaner",
    name: "Text Cleaner",
    change: async (page) => {
      await page.getByRole("button", { name: "Trim edges" }).click()
    },
    expected: "“Lemon tart”",
  },
]

for (const fixture of textToolCases) {
  test(`${fixture.name} is a compute page whose answer updates on a field change`, async ({
    page,
  }) => {
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    const result = page.locator("[data-compute-result]")
    await expect(result.locator('[data-block-kind="code"]').first()).toBeVisible()

    await fixture.change(page)

    await expect(result).toContainText(fixture.expected)
    if (fixture.check !== undefined) await fixture.check(result)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

/**
 * Batch 1 ports: every page must be a compute host with a ready result, and
 * the deterministic ones must prerender their default answer for the first
 * paint. Password pages are nondeterministic, so only their mounted state is
 * checked.
 */
interface BatchComputeCase {
  readonly slug: string
  readonly name: string
  readonly expected: string
  readonly prerender?: boolean
}

const batchComputeCases: ReadonlyArray<BatchComputeCase> = [
  { slug: "color-tools", name: "Color Picker", expected: "#F4A261", prerender: true },
  { slug: "palette-generator", name: "Palette Generator", expected: "#F4A261", prerender: true },
  { slug: "contrast-checker", name: "Contrast Checker", expected: "16.61:1", prerender: true },
  { slug: "csv-to-json", name: "CSV to JSON", expected: "Ada", prerender: true },
  { slug: "json-to-csv", name: "JSON to CSV", expected: "Ada", prerender: true },
  { slug: "json-formatter", name: "JSON Formatter", expected: "Liteutils", prerender: true },
  { slug: "bmi-calculator", name: "BMI Calculator", expected: "22.9", prerender: true },
  { slug: "loan-calculator", name: "Loan Calculator", expected: "$1,798.65", prerender: true },
  {
    slug: "timezone-converter",
    name: "Time Zone Converter",
    expected: "2026-01-15 15:00",
    prerender: true,
  },
  {
    slug: "temperature-converter",
    name: "Temperature Converter",
    expected: "180 °C",
    prerender: true,
  },
  { slug: "unit-converter", name: "Unit Converter", expected: "1 m = 3.28084 ft", prerender: true },
  { slug: "password-generator", name: "Password Generator", expected: "20 characters" },
  { slug: "passphrase-generator", name: "Passphrase Generator", expected: "200 words" },
  {
    slug: "baking-pan-converter",
    name: "Pan Match",
    expected: "314.2 cm²",
    prerender: true,
  },
]

for (const fixture of batchComputeCases) {
  test(`${fixture.name} is a compute page with a default answer`, async ({ page, request }) => {
    if (fixture.prerender === true) {
      const response = await request.get(`/tools/${fixture.slug}`)
      expect(response.ok()).toBe(true)
      const html = await response.text()
      expect(html).toContain(fixture.expected)
      expect(html).toContain("data-compute-result")
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    await expect(page.locator("[data-compute-result]")).toContainText(fixture.expected)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

test("BMI updates from a height and weight change", async ({ page }) => {
  await page.goto("/tools/bmi-calculator")
  await waitForReady(page)
  await page.getByRole("textbox", { name: "Height" }).fill("190")
  await page.getByRole("textbox", { name: "Weight" }).fill("80")
  await expect(page.locator("[data-compute-result] [data-block-kind='metric']")).toContainText(
    "22.2",
  )
})

test("temperature converts a Fahrenheit oven setting", async ({ page }) => {
  await page.goto("/tools/temperature-converter")
  await waitForReady(page)
  await page.getByRole("button", { name: "Fahrenheit", exact: true }).click()
  await page.getByRole("textbox", { name: "Temperature" }).fill("350")
  await expect(page.locator("[data-compute-result]")).toContainText("177 °C")
  await expect(page.locator("[data-compute-result]")).toContainText("Gas mark 4")
  await expect(page.locator("[data-compute-result]")).toContainText("157 °C fan")
})

test("unit converter updates when the category and units change", async ({ page }) => {
  await page.goto("/tools/unit-converter")
  await waitForReady(page)
  await page.getByRole("combobox", { name: "Category" }).click()
  await page.getByRole("option", { name: "Mass", exact: true }).click()
  await page.getByRole("combobox", { name: "From unit" }).click()
  await page.getByRole("option", { name: "Kilogram (kg)", exact: true }).click()
  await page.getByRole("combobox", { name: "To unit" }).click()
  await page.getByRole("option", { name: "Pound (lb)", exact: true }).click()
  await expect(page.locator("[data-compute-result]")).toContainText("1 kg = 2.204623 lb")
})

test("CSV to JSON updates from the text pane", async ({ page }) => {
  await page.goto("/tools/csv-to-json")
  await waitForReady(page)
  await page.getByRole("textbox", { name: "CSV rows" }).fill("name,age\nAda,36")
  await expect(page.locator("[data-compute-result]")).toContainText('"name": "Ada"')
  await expect(page.locator("[data-compute-result]")).toContainText('"age": "36"')
})

test("CSV Charts prerenders its local chart and redraws from new rows", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/csv-chart")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("Revenue by month")
  expect(html).toContain('data-block-kind="chart"')
  expect(html).not.toContain("data-compute-skeleton")

  await page.goto("/tools/csv-chart")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("CSV Charts")
  const result = page.locator("[data-compute-result]")
  await expect(result.locator('[data-block-kind="chart"]')).toBeVisible()
  await expect(result).toContainText("Jan")

  await page.getByRole("textbox", { name: "CSV rows" }).fill("month,revenue\nMay,50\nJune,70")
  await expect(result).toContainText("May")
  await expect(result).toContainText("June")
  await expect(result).not.toContainText("Jan")
  await expect(result.locator('[data-block-kind="chart"]')).toBeVisible()
  expect(await pipelineActivations(page)).toBe(0)
})

test("JSON formatter minifies from a field change", async ({ page }) => {
  await page.goto("/tools/json-formatter")
  await waitForReady(page)
  await page.getByRole("switch", { name: "Minify" }).click()
  await expect(page.locator("[data-compute-result]")).toContainText(
    '{"name":"Liteutils","tools":12,"local":true}',
  )
})

test("CSS Button Generator prerenders and updates its ruleset locally", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/css-button-generator")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("box-shadow: 0 6px 0 #111111;")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.goto("/tools/css-button-generator")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("CSS Button Generator")
  const result = page.locator("[data-compute-result]")
  const code = result.locator('[data-block-kind="code"] code')
  await expect(code.first()).toHaveText(".button {")
  await expect(result).toContainText("box-shadow: 0 6px 0 #111111;")

  await page.getByRole("textbox", { name: "Corner radius" }).fill("0")
  await expect(result).toContainText("border-radius: 0px;")
  await expect(result).not.toContainText("border-radius: 12px;")
  expect(await pipelineActivations(page)).toBe(0)
})

test("JSONPath Tester resolves a safe path and explains a missing match", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/json-path")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("compilers")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.goto("/tools/json-path")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("JSONPath Tester")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText('"compilers"')

  const query = page.getByRole("textbox", { name: "JSONPath query" })
  await query.fill("$.team[0].name")
  await expect(result).toContainText('"Ada"')

  await query.fill("$.team[9]")
  await expect(result).toContainText("No value matched that JSONPath.")
  expect(await pipelineActivations(page)).toBe(0)
})

test("Pan Match updates from a new pan size", async ({ page }) => {
  await page.goto("/tools/baking-pan-converter")
  await waitForReady(page)
  await page.getByLabel("Diameter or side").fill("23")
  await expect(page.locator("[data-compute-result]")).toContainText("415.5 cm²")
  await expect(page.locator("[data-compute-result]")).toContainText("2.08 L")
})

test("Password Generator honours a new length", async ({ page }) => {
  await page.goto("/tools/password-generator")
  await waitForReady(page)
  await page.getByRole("textbox", { name: "Length" }).fill("32")
  await expect(page.locator("[data-compute-result]")).toContainText("32 characters")
  const secret = await page
    .locator("[data-compute-result] [data-block-kind='text'] pre")
    .first()
    .textContent()
  expect(secret?.trim()).toHaveLength(32)
})

/**
 * Batch 2 ports: the same first-preset check as Batch 1. UUID Generator is
 * nondeterministic, so its answer is only checked after mounting.
 */
const batchTwoComputeCases: ReadonlyArray<BatchComputeCase> = [
  { slug: "recipe-scaler", name: "Recipe Scaler", expected: "300g flour", prerender: true },
  { slug: "tdee-calculator", name: "TDEE Calculator", expected: "2,759 kcal/day", prerender: true },
  {
    slug: "number-base-converter",
    name: "Number Base Converter",
    expected: "255 in base 10 → base 16",
    prerender: true,
  },
  { slug: "px-to-rem", name: "Pixel to Rem Converter", expected: "1rem", prerender: true },
  {
    slug: "regex-tester",
    name: "Regex Tester",
    expected: "Built in [2024], shipped in [2026]",
    prerender: true,
  },
  {
    slug: "slug-generator",
    name: "Slug Generator",
    expected: "creme-brulee-at-cafe-2026",
    prerender: true,
  },
  { slug: "sql-formatter", name: "SQL Formatter", expected: "u.active = TRUE", prerender: true },
  { slug: "url-encoder", name: "URL Encoder", expected: "a%20b%26c", prerender: true },
  { slug: "url-decoder", name: "URL Decoder", expected: "a b+c", prerender: true },
  { slug: "uuid-generator", name: "UUID Generator", expected: "5 UUIDs" },
  { slug: "random-hex", name: "Random Hex Generator", expected: "128.0 bits" },
  {
    slug: "speed-converter",
    name: "Speed Converter",
    expected: "1 km/h = 0.621371 mph",
    prerender: true,
  },
  { slug: "csv-cleaner", name: "CSV Cleaner", expected: "Ada Lovelace", prerender: true },
  {
    slug: "url-parser",
    name: "URL Parser",
    expected: "example.com:8443",
    prerender: true,
  },
]

for (const fixture of batchTwoComputeCases) {
  test(`${fixture.name} is a compute page with a default answer`, async ({ page, request }) => {
    if (fixture.prerender === true) {
      const response = await request.get(`/tools/${fixture.slug}`)
      expect(response.ok()).toBe(true)
      const html = await response.text()
      expect(html).toContain(fixture.expected)
      expect(html).toContain("data-compute-result")
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    await expect(page.locator("[data-compute-result]")).toContainText(fixture.expected)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

interface BatchTwoInteraction {
  readonly slug: string
  readonly name: string
  readonly change: (page: Page) => Promise<void>
  readonly expected: string
  readonly check?: (result: Locator) => Promise<void>
}

const batchTwoInteractions: ReadonlyArray<BatchTwoInteraction> = [
  {
    slug: "recipe-scaler",
    name: "Recipe Scaler",
    change: async (page) => {
      await page.getByRole("textbox", { name: "To servings" }).fill("8")
    },
    expected: "400g flour",
  },
  {
    slug: "tdee-calculator",
    name: "TDEE Calculator",
    change: async (page) => {
      await page.getByRole("combobox", { name: "Activity" }).click()
      await page.getByRole("option", { name: "Active — 6–7 days a week" }).click()
    },
    expected: "3,071 kcal/day",
  },
  {
    slug: "number-base-converter",
    name: "Number Base Converter",
    change: async (page) => {
      await page.getByRole("textbox", { name: "To base" }).fill("2")
    },
    expected: "11111111",
  },
  {
    slug: "px-to-rem",
    name: "Pixel to Rem Converter",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Value", exact: true }).fill("32")
    },
    expected: "2rem",
  },
  {
    slug: "regex-tester",
    name: "Regex Tester",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Replace with" }).fill("<$&>")
    },
    expected: "Built in <2024>, shipped in <2026>",
  },
  {
    slug: "slug-generator",
    name: "Slug Generator",
    change: async (page) => {
      await page.getByRole("button", { name: "Underscore" }).click()
    },
    expected: "creme_brulee_at_cafe_2026",
  },
  {
    slug: "sql-formatter",
    name: "SQL Formatter",
    change: async (page) => {
      await page.getByRole("textbox", { name: "SQL" }).fill("select 1")
    },
    expected: "SELECT",
    check: async (result) => {
      await expect(result.locator('[data-block-kind="code"] code')).toHaveText(["SELECT", "  1"])
    },
  },
  {
    slug: "url-encoder",
    name: "URL Encoder",
    change: async (page) => {
      await page.getByRole("switch", { name: "Spaces as +" }).click()
    },
    expected: "a+b%26c",
  },
  {
    slug: "uuid-generator",
    name: "UUID Generator",
    change: async (page) => {
      await page.getByRole("button", { name: "v7 — time-ordered" }).click()
      await page.getByRole("textbox", { name: "How many" }).fill("2")
    },
    expected: "2 UUIDs",
    check: async (result) => {
      await expect(result).toContainText("v7 (time-ordered)")
      await expect(result.locator('[data-block-kind="code"] code')).toHaveText([
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
      ])
    },
  },
  {
    slug: "csv-cleaner",
    name: "CSV Cleaner",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Rename columns" }).fill("person,role,city,tags")
      await page.getByRole("textbox", { name: "Columns to split" }).fill("tags")
    },
    expected: "person",
    check: async (result) => {
      await expect(result).toContainText("tags 1")
      await expect(result).toContainText("math")
    },
  },
  {
    slug: "query-string-builder",
    name: "Query String Builder",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Parameters" }).fill("q=hello world\npage=2")
    },
    expected: "q=hello%20world&page=2",
  },
]

for (const fixture of batchTwoInteractions) {
  test(`${fixture.name} updates from a field change`, async ({ page }) => {
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await fixture.change(page)
    const result = page.locator("[data-compute-result]")
    await expect(result).toContainText(fixture.expected)
    if (fixture.check !== undefined) await fixture.check(result)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

test("ROT13 prerenders its answer and updates from the text pane", async ({ page, request }) => {
  const response = await request.get("/tools/rot13")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("Uryyb, jbeyq!")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/rot13")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("ROT13")
  const result = page.locator("[data-compute-result]")
  await expect(result.locator('[data-block-kind="code"] code')).toHaveText(["Uryyb, jbeyq!"])

  await page.getByRole("textbox", { name: "Text" }).fill("Why?")
  await expect(result.locator('[data-block-kind="code"] code')).toHaveText(["Jul?"])
  expect(await pipelineActivations(page)).toBe(0)
})

test("character counter reports the default text and updates from the pane", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/character-counter")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-result")
  expect(html).toContain("Characters")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/character-counter")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Character Counter")
  const metric = page.locator('[data-compute-result] [data-block-kind="metric"]')
  await expect(metric).toContainText("Characters")

  await page.getByRole("textbox", { name: "Text" }).fill("Hello world")
  await expect(metric).toContainText("11")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("Lines")
  await expect(result).toContainText("1 (1 non-empty)")
  expect(await pipelineActivations(page)).toBe(0)
})

test("Bold Text Generator styles and restores text without a job", async ({ page, request }) => {
  const response = await request.get("/tools/bold-text-generator")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("𝐇𝐞𝐥𝐥𝐨, 𝐰𝐨𝐫𝐥𝐝!")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/bold-text-generator")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Bold Text Generator")
  const result = page.locator("[data-compute-result]")
  await expect(result.locator('[data-block-kind="code"] code')).toHaveText(["𝐇𝐞𝐥𝐥𝐨, 𝐰𝐨𝐫𝐥𝐝!"])

  await page.getByRole("textbox", { name: "Text" }).fill("Hi")
  await expect(result.locator('[data-block-kind="code"] code')).toHaveText(["𝐇𝐢"])

  await page.getByRole("button", { name: "Plain" }).click()
  await expect(result.locator('[data-block-kind="code"] code')).toHaveText(["Hi"])
  expect(await pipelineActivations(page)).toBe(0)
})

/**
 * Batch 3 ports: same first-preset check as earlier batches. Every page is
 * deterministic, so the default answer must also be present in the prerender.
 */
const batchThreeComputeCases: ReadonlyArray<BatchComputeCase> = [
  {
    slug: "text-diff",
    name: "Text Diff",
    expected: "1 added · 1 removed",
    prerender: true,
  },
  {
    slug: "flashcards",
    name: "Study Cards",
    expected: "capital of France?",
    prerender: true,
  },
  {
    slug: "lorem-ipsum",
    name: "Lorem Ipsum",
    expected: "Lorem ipsum dolor sit amet",
    prerender: true,
  },
  {
    slug: "markdown-preview",
    name: "Markdown Preview",
    expected: "Field Notes",
    prerender: true,
  },
  {
    slug: "markdown-to-html",
    name: "Markdown to HTML",
    expected: "Field Notes",
    prerender: true,
  },
  { slug: "reading-time", name: "Reading Time", expected: "13 sec", prerender: true },
  {
    slug: "text-redactor",
    name: "Text Redactor",
    expected: "[email]",
    prerender: true,
  },
  {
    slug: "border-radius",
    name: "Border Radius",
    expected: "12px 4px 12px 4px",
    prerender: true,
  },
  {
    slug: "css-shadow",
    name: "Shadow Generator",
    expected: "0 2px 0 #111",
    prerender: true,
  },
  {
    slug: "gradient-generator",
    name: "Gradient Generator",
    expected: "linear-gradient(135deg, #F4A261, #E76F51)",
    prerender: true,
  },
  {
    slug: "type-scale",
    name: "Type Scale",
    expected: "48.83px",
    prerender: true,
  },
]

for (const fixture of batchThreeComputeCases) {
  test(`${fixture.name} is a compute page with a default answer`, async ({ page, request }) => {
    if (fixture.prerender === true) {
      const response = await request.get(`/tools/${fixture.slug}`)
      expect(response.ok()).toBe(true)
      const html = await response.text()
      expect(html).toContain(fixture.expected)
      expect(html).toContain("data-compute-result")
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    await expect(page.locator("[data-compute-result]")).toContainText(fixture.expected)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

const batchThreeInteractions: ReadonlyArray<BatchTwoInteraction> = [
  {
    slug: "text-diff",
    name: "Text Diff",
    change: async (page) => {
      await page
        .getByRole("textbox", { name: "Revised" })
        .fill(
          'const total = price * quantity;\nif (total > 100) {\n  console.log("Large order");\n}\nreturn total;',
        )
    },
    expected: "No differences.",
  },
  {
    slug: "flashcards",
    name: "Study Cards",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Cards" }).fill("Q :: A")
      await page.getByRole("textbox", { name: "Card separator" }).fill("::")
    },
    expected: "Deck preview: 1 card",
    check: async (result) => {
      await expect(result.locator('[data-block-kind="table"]')).toContainText("Q")
    },
  },
  {
    slug: "lorem-ipsum",
    name: "Lorem Ipsum",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Paragraphs" }).fill("1")
      await page.getByRole("textbox", { name: "Sentences per paragraph" }).fill("1")
    },
    expected: "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  },
  {
    slug: "markdown-preview",
    name: "Markdown Preview",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Markdown" }).fill("# Changed")
    },
    expected: "Changed",
    check: async (result) => {
      await expect(result.locator('[data-block-kind="code"] code')).toHaveText("<h1>Changed</h1>")
    },
  },
  {
    slug: "markdown-to-html",
    name: "Markdown to HTML",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Document title" }).fill("Release Notes")
    },
    expected: "Release Notes",
  },
  {
    slug: "reading-time",
    name: "Reading Time",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Reading speed" }).fill("100")
    },
    expected: "26 sec",
  },
  {
    slug: "text-redactor",
    name: "Text Redactor",
    change: async (page) => {
      await page.getByRole("switch", { name: "Names" }).click()
    },
    expected: "Ada Lovelace",
  },
  {
    slug: "border-radius",
    name: "Border Radius",
    change: async (page) => {
      await page.getByRole("button", { name: "Organic blob" }).click()
    },
    expected: "12% 4% 12% 4% / 90% 88% 90% 88%",
  },
  {
    slug: "css-shadow",
    name: "Shadow Generator",
    change: async (page) => {
      await page.getByRole("switch", { name: "Inset every layer" }).click()
    },
    expected: "inset 0 2px 0 #111",
  },
  {
    slug: "gradient-generator",
    name: "Gradient Generator",
    change: async (page) => {
      await page.getByRole("button", { name: "Radial" }).click()
    },
    expected: "radial-gradient(circle at center",
  },
  {
    slug: "type-scale",
    name: "Type Scale",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Ratio" }).fill("1.5")
    },
    expected: "121.5px",
  },
]

for (const fixture of batchThreeInteractions) {
  test(`${fixture.name} updates from a field change`, async ({ page }) => {
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await fixture.change(page)
    const result = page.locator("[data-compute-result]")
    await expect(result).toContainText(fixture.expected)
    if (fixture.check !== undefined) await fixture.check(result)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

/**
 * Batch 4 ports: same first-preset check as earlier batches. The random
 * picker is nondeterministic, so it has no prerendered answer; the age
 * calculator's default "as of today" is only checked for its fixed birth date.
 */
const batchFourComputeCases: ReadonlyArray<BatchComputeCase> = [
  {
    slug: "age-calculator",
    name: "Age Calculator",
    expected: "Born 1990-04-12",
    prerender: true,
  },
  {
    slug: "date-difference",
    name: "Date Difference",
    expected: "31 days",
    prerender: true,
  },
  {
    slug: "fuel-economy-converter",
    name: "Fuel Economy Converter",
    expected: "12.75 km/L",
    prerender: true,
  },
  {
    slug: "pace-calculator",
    name: "Pace Calculator",
    expected: "5:00 /km",
    prerender: true,
  },
  {
    slug: "percentage-calculator",
    name: "Percentage Calculator",
    expected: "20% of 250",
    prerender: true,
  },
  {
    slug: "random-picker",
    name: "Random Picker",
    expected: "Browser crypto",
  },
  {
    slug: "roi-calculator",
    name: "ROI Calculator",
    expected: "50.00%",
    prerender: true,
  },
  {
    slug: "roman-numeral-converter",
    name: "Roman Numeral Converter",
    expected: "MMXXVI",
    prerender: true,
  },
  {
    slug: "salary-calculator",
    name: "Salary Calculator",
    expected: "$62,400.00",
    prerender: true,
  },
  {
    slug: "savings-goal",
    name: "Savings Goal Calculator",
    expected: "$132.42",
    prerender: true,
  },
]

for (const fixture of batchFourComputeCases) {
  test(`${fixture.name} is a compute page with a default answer`, async ({ page, request }) => {
    if (fixture.prerender === true) {
      const response = await request.get(`/tools/${fixture.slug}`)
      expect(response.ok()).toBe(true)
      const html = await response.text()
      expect(html).toContain(fixture.expected)
      expect(html).toContain("data-compute-result")
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    await expect(page.locator("[data-compute-result]")).toContainText(fixture.expected)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

const batchFourInteractions: ReadonlyArray<BatchTwoInteraction> = [
  {
    slug: "age-calculator",
    name: "Age Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "As of" }).fill("2026-12-04")
    },
    expected: "36y 7m 22d",
  },
  {
    slug: "date-difference",
    name: "Date Difference",
    change: async (page) => {
      await page.getByRole("textbox", { name: "End date" }).fill("2026-01-15")
    },
    expected: "14 days",
  },
  {
    slug: "fuel-economy-converter",
    name: "Fuel Economy Converter",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Consumption" }).fill("40")
    },
    expected: "17.01 km/L",
  },
  {
    slug: "pace-calculator",
    name: "Pace Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Minutes" }).fill("40")
    },
    expected: "4:00 /km",
  },
  {
    slug: "percentage-calculator",
    name: "Percentage Calculator",
    change: async (page) => {
      await page.getByRole("button", { name: "Percent change", exact: true }).click()
    },
    expected: "25%",
  },
  {
    slug: "random-picker",
    name: "Random Picker",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Entries" }).fill("A\nB")
    },
    expected: "2 entered",
  },
  {
    slug: "roi-calculator",
    name: "ROI Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Initial investment" }).fill("2000")
      await page.getByRole("textbox", { name: "Final value" }).fill("3000")
      await page.getByRole("textbox", { name: "Holding period" }).fill("5")
    },
    expected: "8.45%",
  },
  {
    slug: "roman-numeral-converter",
    name: "Roman Numeral Converter",
    change: async (page) => {
      await page.getByRole("button", { name: "Roman → number", exact: true }).click()
      await page.getByRole("textbox", { name: "Value" }).fill("MMXXVI")
    },
    expected: "2026",
  },
  {
    slug: "salary-calculator",
    name: "Salary Calculator",
    change: async (page) => {
      await page.getByRole("button", { name: "Annual salary", exact: true }).click()
      await page.getByRole("textbox", { name: "Annual salary" }).fill("80000")
    },
    expected: "$80,000.00",
  },
  {
    slug: "savings-goal",
    name: "Savings Goal Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Annual rate" }).fill("0")
    },
    expected: "$150.00",
  },
]

for (const fixture of batchFourInteractions) {
  test(`${fixture.name} updates from a field change`, async ({ page }) => {
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await fixture.change(page)
    const result = page.locator("[data-compute-result]")
    await expect(result).toContainText(fixture.expected)
    if (fixture.check !== undefined) await fixture.check(result)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

/**
 * Batch 5 ports: same first-preset check as earlier batches. All ten pages are
 * deterministic, so the default answer is also checked in the prerender.
 */
const batchFiveComputeCases: ReadonlyArray<BatchComputeCase> = [
  {
    slug: "typography-converter",
    name: "Typography Converter",
    expected: "1 rem",
    prerender: true,
  },
  {
    slug: "unit-price",
    name: "Unit Price Comparison",
    expected: "10.0% cheaper per g",
    prerender: true,
  },
  {
    slug: "vat-calculator",
    name: "VAT / GST / Sales Tax Calculator",
    expected: "Added 20.00% tax to $100.00",
    prerender: true,
  },
  {
    slug: "profit-margin",
    name: "Profit Margin Calculator",
    expected: "40.00%",
    prerender: true,
  },
  { slug: "tip-split", name: "Bill Split", expected: "$35.40", prerender: true },
  {
    slug: "brine-calculator",
    name: "Brine Calculator",
    expected: "50 g",
    prerender: true,
  },
  {
    slug: "butter-converter",
    name: "Butter Converter",
    expected: "113 g",
    prerender: true,
  },
  {
    slug: "coffee-ratio",
    name: "Coffee Ratio Calculator",
    expected: "288 g",
    prerender: true,
  },
  {
    slug: "cooking-time",
    name: "Cooking Time Calculator",
    expected: "75–90 min",
    prerender: true,
  },
  {
    slug: "grocery-scaler",
    name: "Grocery Scaler",
    expected: "4 onions",
    prerender: true,
  },
]

for (const fixture of batchFiveComputeCases) {
  test(`${fixture.name} is a compute page with a default answer`, async ({ page, request }) => {
    if (fixture.prerender === true) {
      const response = await request.get(`/tools/${fixture.slug}`)
      expect(response.ok()).toBe(true)
      const html = await response.text()
      expect(html).toContain(fixture.expected)
      expect(html).toContain("data-compute-result")
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    await expect(page.locator("[data-compute-result]")).toContainText(fixture.expected)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

const batchFiveInteractions: ReadonlyArray<BatchTwoInteraction> = [
  {
    slug: "typography-converter",
    name: "Typography Converter",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Value", exact: true }).fill("32")
    },
    expected: "2 rem",
  },
  {
    slug: "unit-price",
    name: "Unit Price Comparison",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Item A price" }).fill("3")
    },
    expected: "16.7% cheaper per g",
  },
  {
    slug: "vat-calculator",
    name: "VAT / GST / Sales Tax Calculator",
    change: async (page) => {
      await page.getByRole("button", { name: "Remove tax (gross to net)" }).click()
    },
    expected: "$16.67",
  },
  {
    slug: "profit-margin",
    name: "Profit Margin Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Selling price" }).fill("125")
    },
    expected: "52.00%",
  },
  {
    slug: "tip-split",
    name: "Bill Split",
    change: async (page) => {
      await page.getByRole("textbox", { name: "People" }).fill("2")
    },
    expected: "$70.80",
  },
  {
    slug: "brine-calculator",
    name: "Brine Calculator",
    change: async (page) => {
      await page.getByRole("button", { name: "Dry brine" }).click()
      await page.getByRole("textbox", { name: "Food weight" }).fill("1000")
      await page.getByRole("textbox", { name: "Salt", exact: true }).fill("2.5")
    },
    expected: "25 g",
  },
  {
    slug: "butter-converter",
    name: "Butter Converter",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Amount" }).fill("2")
    },
    expected: "226 g",
  },
  {
    slug: "coffee-ratio",
    name: "Coffee Ratio Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Water (optional)" }).fill("300")
    },
    expected: "300 g",
  },
  {
    slug: "cooking-time",
    name: "Cooking Time Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Weight" }).fill("2")
    },
    expected: "100–120 min",
  },
  {
    slug: "grocery-scaler",
    name: "Grocery Scaler",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Scale factor" }).fill("3")
    },
    expected: "6 onions",
  },
]

for (const fixture of batchFiveInteractions) {
  test(`${fixture.name} updates from a field change`, async ({ page }) => {
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await fixture.change(page)
    const result = page.locator("[data-compute-result]")
    await expect(result).toContainText(fixture.expected)
    if (fixture.check !== undefined) await fixture.check(result)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

/**
 * Batch 6 ports: the ten remaining kitchen and health rows. All ten are
 * deterministic, so the default answer is also checked in the prerender.
 */
const batchSixComputeCases: ReadonlyArray<BatchComputeCase> = [
  {
    slug: "ingredient-converter",
    name: "Ingredient Converter",
    expected: "127.2 g",
    prerender: true,
  },
  {
    slug: "pizza-dough",
    name: "Pizza Dough Calculator",
    expected: "1000 g",
    prerender: true,
  },
  {
    slug: "serving-planner",
    name: "Serving Planner",
    expected: "12 guests + 10% buffer",
    prerender: true,
  },
  {
    slug: "sourdough-hydration",
    name: "Sourdough Hydration Calculator",
    expected: "77.27%",
    prerender: true,
  },
  {
    slug: "body-fat-calculator",
    name: "Body Fat Calculator",
    expected: "16.1%",
    prerender: true,
  },
  {
    slug: "heart-rate-zones",
    name: "Heart Rate Zones",
    expected: "171–190 bpm",
    prerender: true,
  },
  {
    slug: "macro-calculator",
    name: "Macro Calculator",
    expected: "165 / 220 / 73 g",
    prerender: true,
  },
  {
    slug: "one-rep-max",
    name: "One Rep Max Calculator",
    expected: "115.5 kg",
    prerender: true,
  },
  {
    slug: "pregnancy-due-date",
    name: "Pregnancy Due Date Calculator",
    expected: "2026-10-08",
    prerender: true,
  },
  {
    slug: "sleep-calculator",
    name: "Sleep Calculator",
    expected: "21:45",
    prerender: true,
  },
]

for (const fixture of batchSixComputeCases) {
  test(`${fixture.name} is a compute page with a default answer`, async ({ page, request }) => {
    if (fixture.prerender === true) {
      const response = await request.get(`/tools/${fixture.slug}`)
      expect(response.ok()).toBe(true)
      const html = await response.text()
      expect(html).toContain(fixture.expected)
      expect(html).toContain("data-compute-result")
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    await expect(page.locator("[data-compute-result]")).toContainText(fixture.expected)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

const batchSixInteractions: ReadonlyArray<BatchTwoInteraction> = [
  {
    slug: "ingredient-converter",
    name: "Ingredient Converter",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Amount" }).fill("2")
    },
    expected: "254.4 g",
  },
  {
    slug: "pizza-dough",
    name: "Pizza Dough Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Dough balls" }).fill("6")
    },
    expected: "1500 g",
  },
  {
    slug: "serving-planner",
    name: "Serving Planner",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Guests" }).fill("20")
    },
    expected: "20 guests + 10% buffer",
  },
  {
    slug: "sourdough-hydration",
    name: "Sourdough Hydration Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Target hydration" }).fill("80")
    },
    expected: "81.82%",
  },
  {
    slug: "body-fat-calculator",
    name: "Body Fat Calculator",
    change: async (page) => {
      await page.getByRole("button", { name: "Female", exact: true }).click()
    },
    expected: "25.6%",
  },
  {
    slug: "heart-rate-zones",
    name: "Heart Rate Zones",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Resting HR" }).fill("60")
    },
    expected: "177–190 bpm",
  },
  {
    slug: "macro-calculator",
    name: "Macro Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Calories" }).fill("2000")
    },
    expected: "150 / 200 / 67 g",
  },
  {
    slug: "one-rep-max",
    name: "One Rep Max Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Reps", exact: true }).fill("10")
    },
    expected: "130.9 kg",
  },
  {
    slug: "pregnancy-due-date",
    name: "Pregnancy Due Date Calculator",
    change: async (page) => {
      await page.getByLabel("Date", { exact: true }).fill("02/01/2026")
      await page.getByLabel("Date", { exact: true }).press("Tab")
    },
    expected: "2026-11-08",
  },
  {
    slug: "sleep-calculator",
    name: "Sleep Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Wake time" }).fill("08:00")
    },
    expected: "22:45",
  },
]

for (const fixture of batchSixInteractions) {
  test(`${fixture.name} updates from a field change`, async ({ page }) => {
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await fixture.change(page)
    const result = page.locator("[data-compute-result]")
    await expect(result).toContainText(fixture.expected)
    if (fixture.check !== undefined) await fixture.check(result)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

/**
 * Batch 7a ports: the three remaining synchronous health rows. All three are
 * deterministic, so the default answer is also checked in the prerender.
 */
const batchSevenComputeCases: ReadonlyArray<BatchComputeCase> = [
  {
    slug: "step-stride",
    name: "Step Stride",
    expected: "7.50 km",
    prerender: true,
  },
  {
    slug: "waist-to-height",
    name: "Waist Ratio",
    expected: "0.46",
    prerender: true,
  },
  {
    slug: "water-intake",
    name: "Water Goal",
    expected: "2.8 L/day",
    prerender: true,
  },
]

for (const fixture of batchSevenComputeCases) {
  test(`${fixture.name} is a compute page with a default answer`, async ({ page, request }) => {
    if (fixture.prerender === true) {
      const response = await request.get(`/tools/${fixture.slug}`)
      expect(response.ok()).toBe(true)
      const html = await response.text()
      expect(html).toContain(fixture.expected)
      expect(html).toContain("data-compute-result")
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    await expect(page.locator("[data-compute-result]")).toContainText(fixture.expected)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

const batchSevenInteractions: ReadonlyArray<BatchTwoInteraction> = [
  {
    slug: "step-stride",
    name: "Step Stride",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Stride length" }).fill("0.8")
    },
    expected: "8.00 km",
  },
  {
    slug: "waist-to-height",
    name: "Waist Ratio",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Waist", exact: true }).fill("90")
    },
    expected: "0.51",
  },
  {
    slug: "water-intake",
    name: "Water Goal",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Weight", exact: true }).fill("90")
    },
    expected: "3.5 L/day",
  },
]

for (const fixture of batchSevenInteractions) {
  test(`${fixture.name} updates from a field change`, async ({ page }) => {
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await fixture.change(page)
    const result = page.locator("[data-compute-result]")
    await expect(result).toContainText(fixture.expected)
    if (fixture.check !== undefined) await fixture.check(result)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

/**
 * Batch 7c part A: the crypto and QR compute ports. Five tools are
 * nondeterministic, so their answers are only checked after mounting; the QR
 * page is deterministic and also checked in the prerendered HTML.
 */
const batchSevenCComputeCases: ReadonlyArray<BatchComputeCase> = [
  {
    slug: "encrypt-text",
    name: "Encrypt Text",
    expected: "enc1:",
  },
  {
    slug: "decrypt-text",
    name: "Decrypt Text",
    expected: "The launch code is 0421. Share it only with the desk.",
  },
  {
    slug: "jwt-decoder",
    name: "JWT Decoder",
    expected: "valid · HMAC-HS256",
  },
  {
    slug: "jwt-inspect",
    name: "Token Inspector",
    expected: "expired",
  },
  {
    slug: "totp-generator",
    name: "2FA Code Generator (TOTP)",
    expected: "Current code",
  },
  {
    slug: "qr-generator",
    name: "QR Code Generator",
    expected: "M · 15% recovery",
    prerender: true,
  },
]

for (const fixture of batchSevenCComputeCases) {
  test(`${fixture.name} is a compute page with a default answer`, async ({ page, request }) => {
    if (fixture.prerender === true) {
      const response = await request.get(`/tools/${fixture.slug}`)
      expect(response.ok()).toBe(true)
      const html = await response.text()
      expect(html).toContain(fixture.expected)
      expect(html).toContain("data-compute-result")
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    await expect(page.locator("[data-compute-result]")).toContainText(fixture.expected)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

const batchSevenCInteractions: ReadonlyArray<BatchTwoInteraction> = [
  {
    slug: "encrypt-text",
    name: "Encrypt Text",
    change: async (page) => {
      await page
        .getByRole("textbox", { name: "Text", exact: true })
        .fill("A different launch note.")
      await page.getByRole("textbox", { name: "Passphrase", exact: true }).fill("second lantern")
    },
    expected: "enc1:",
    check: async (result) => {
      const locked = await result.locator('[data-block-kind="code"] code').first().textContent()
      expect(locked?.trim()).toMatch(/^enc1:[A-Za-z0-9+/]+={0,2}$/u)
    },
  },
  {
    slug: "decrypt-text",
    name: "Decrypt Text",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Passphrase", exact: true }).fill("wrong lantern")
    },
    expected:
      "Wrong passphrase or the encrypted message is damaged. Check the passphrase and try again.",
  },
  {
    slug: "jwt-decoder",
    name: "JWT Decoder",
    change: async (page) => {
      await page.getByRole("textbox", { name: "HMAC secret (optional)" }).fill("wrong secret")
    },
    expected: "invalid · the signature does not match the secret",
  },
  {
    slug: "jwt-inspect",
    name: "Token Inspector",
    change: async (page) => {
      await page.getByRole("textbox", { name: "HMAC secret (optional)" }).fill("wrong secret")
    },
    expected: "invalid HMAC",
  },
  {
    slug: "totp-generator",
    name: "2FA Code Generator (TOTP)",
    change: async (page) => {
      await page
        .getByRole("textbox", { name: "Base32 secret or otpauth link" })
        .fill("JBSWY3DP!!!!")
    },
    expected: 'The TOTP secret contains "!", which is not Base32.',
  },
  {
    slug: "qr-generator",
    name: "QR Code Generator",
    change: async (page) => {
      await page.getByRole("button", { name: "Text", exact: true }).click()
    },
    expected: "Liteutils keeps this QR local.",
    check: async (result) => {
      await expect(result.locator('img[alt="Text QR code"]')).toBeVisible()
    },
  },
]

for (const fixture of batchSevenCInteractions) {
  test(`${fixture.name} updates from a field change`, async ({ page }) => {
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await fixture.change(page)
    const result = page.locator("[data-compute-result]")
    await expect(result).toContainText(fixture.expected)
    if (fixture.check !== undefined) await fixture.check(result)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

test("nondeterministic crypto pages keep their answer out of the prerendered HTML", async ({
  request,
}) => {
  const cases: ReadonlyArray<{ readonly slug: string; readonly leak: RegExp | string }> = [
    { slug: "encrypt-text", leak: /enc1:[A-Za-z0-9+/]{40,}={0,2}/u },
    { slug: "decrypt-text", leak: "The launch code is 0421. Share it only with the desk." },
    { slug: "jwt-decoder", leak: "valid · HMAC-HS256" },
    { slug: "jwt-inspect", leak: '"secondsRemaining"' },
    { slug: "totp-generator", leak: "Expires in " },
  ]

  for (const fixture of cases) {
    const response = await request.get(`/tools/${fixture.slug}`)
    expect(response.ok(), fixture.slug).toBe(true)
    const html = await response.text()
    expect(html, fixture.slug).toContain("data-compute-skeleton")
    expect(html, fixture.slug).not.toContain("data-compute-result")
    if (typeof fixture.leak === "string") {
      expect(html, fixture.slug).not.toContain(fixture.leak)
    } else {
      expect(html, fixture.slug).not.toMatch(fixture.leak)
    }
  }
})

test("private crypto inputs never enter the URL", async ({ page }) => {
  const cases: ReadonlyArray<{
    readonly slug: string
    readonly fields: ReadonlyArray<readonly [label: string, value: string]>
  }> = [
    {
      slug: "encrypt-text",
      fields: [
        ["Text", "private encrypt text 9137"],
        ["Passphrase", "private passphrase 2468"],
      ],
    },
    {
      slug: "decrypt-text",
      fields: [
        ["Text", "private decrypt text 9137"],
        ["Passphrase", "private passphrase 2468"],
      ],
    },
    {
      slug: "jwt-decoder",
      fields: [
        ["JWT", "private.jwt.token.9137"],
        ["HMAC secret (optional)", "private secret 1357"],
      ],
    },
    {
      slug: "jwt-inspect",
      fields: [
        ["JWT", "private.jwt.token.9137"],
        ["HMAC secret (optional)", "private secret 1357"],
      ],
    },
    {
      slug: "totp-generator",
      fields: [["Base32 secret or otpauth link", "private totp secret 2468"]],
    },
    {
      slug: "qr-generator",
      fields: [["URL", "https://private.example/9137"]],
    },
  ]

  for (const fixture of cases) {
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    for (const [label, value] of fixture.fields) {
      const field = page.getByRole("textbox", { name: label, exact: true })
      await field.fill(value)
      await expect(field, `${fixture.slug} ${label}`).toHaveValue(value)
    }
    const search = new URL(page.url()).search
    for (const [label, value] of fixture.fields) {
      expect(search, `${fixture.slug} ${label}`).not.toContain(value)
      expect(search, `${fixture.slug} ${label}`).not.toContain(encodeURIComponent(value))
      expect(search, `${fixture.slug} ${label}`).not.toContain(value.replaceAll(" ", "+"))
    }
  }
})

test("the QR result downloads its SVG from the block, without a compute action", async ({
  page,
}) => {
  await page.goto("/tools/qr-generator")
  await waitForReady(page)
  const result = page.locator("[data-compute-result]")
  const svg = result.getByRole("link", { name: "Download SVG" })
  await expect(svg).toBeVisible()
  await expect(svg).toHaveAttribute("download", "qr-code.svg")
  await expect(svg).toHaveAttribute("href", /^data:image\/svg\+xml;charset=utf-8,/)
  await expect(result.getByRole("button", { name: "Download PNG" })).toBeVisible()
  await expect(
    result.locator("[data-compute-actions]").getByRole("button", { name: /^Download/u }),
  ).toHaveCount(0)
  await expect(result.locator('img[alt="URL QR code"]')).toBeVisible()
})

/**
 * Batch 7d document ports: the native page is a synchronous preview, while the
 * finished PDF is rendered in the async Download PDF action.
 */
interface DocumentComputeCase {
  readonly slug: string
  readonly name: string
  readonly prerender: ReadonlyArray<string>
  readonly defaultMetric: string
  readonly change: (page: Page) => Promise<void>
  readonly changedMetric?: string
  readonly changedText: string
  readonly fileName: string
}

const documentComputeCases: ReadonlyArray<DocumentComputeCase> = [
  {
    slug: "invoice-generator",
    name: "Invoice Generator",
    prerender: ["$1,818.00", "Invoice no.", "Acme Studio"],
    defaultMetric: "$1,818.00",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Tax", exact: true }).fill("0")
    },
    changedMetric: "$1,515.00",
    changedText: "$1,515.00",
    fileName: "invoice-inv-104.pdf",
  },
  {
    slug: "quote-generator",
    name: "Quote / Estimate Generator",
    prerender: ["$6,300.00", "Jan 3, 2027", "Quote no."],
    defaultMetric: "$6,300.00",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Valid for", exact: true }).fill("45")
    },
    changedText: "Jan 18, 2027",
    fileName: "quote-q-104.pdf",
  },
  {
    slug: "receipt-generator",
    name: "Receipt Generator",
    prerender: ["$250.00", "RCT-20261204", "Payment method"],
    defaultMetric: "$250.00",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Amount paid", exact: true }).fill("300")
    },
    changedMetric: "$300.00",
    changedText: "$300.00",
    fileName: "receipt-2026-12-04.pdf",
  },
]

for (const fixture of documentComputeCases) {
  test(`${fixture.name} prerenders its document, updates and downloads a PDF`, async ({
    page,
    request,
  }) => {
    const response = await request.get(`/tools/${fixture.slug}`)
    expect(response.ok()).toBe(true)
    const html = await response.text()
    for (const text of fixture.prerender) expect(html).toContain(text)
    expect(html).toContain("data-compute-result")
    expect(html).not.toContain("data-compute-skeleton")
    expect(html).not.toContain('data-block-kind="file"')

    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    const result = page.locator("[data-compute-result]")
    const metric = result.locator('[data-block-kind="metric"]')
    await expect(metric).toContainText(fixture.defaultMetric)
    await expect(result.locator('[data-block-kind="file"]')).toHaveCount(0)
    await expect(
      result.locator("[data-compute-actions]").getByRole("button", { name: "Download PDF" }),
    ).toBeVisible()

    await fixture.change(page)
    if (fixture.changedMetric !== undefined) {
      await expect(metric).toContainText(fixture.changedMetric)
    }
    await expect(result).toContainText(fixture.changedText)

    const downloadPromise = page.waitForEvent("download")
    await result.getByRole("button", { name: "Download PDF" }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe(fixture.fileName)
    const bytes = await downloadBytes(download)
    expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-")
    expect(bytes.byteLength).toBeGreaterThan(1_000)
    await expect(page.getByRole("status").filter({ hasText: "Downloaded" }).first()).toContainText(
      fixture.fileName,
    )
    expect(await pipelineActivations(page)).toBe(0)
  })
}

test("document results save only their text summary to the Desk", async ({ page }) => {
  const cases: ReadonlyArray<readonly [slug: string, fileName: string]> = [
    ["invoice-generator", "invoice-generator-result.txt"],
    ["quote-generator", "quote-generator-result.txt"],
    ["receipt-generator", "receipt-generator-result.txt"],
  ]

  for (const [slug] of cases) {
    await page.goto(`/tools/${slug}`)
    await waitForReady(page)
    await expect(page.locator('[data-compute-result] [data-block-kind="file"]')).toHaveCount(0)
    await page.getByTestId("compute-save-to-desk").click()
    await expect(page.getByText("Saved 1 file to the Desk.")).toBeVisible()
  }

  await page.goto("/desk")
  for (const [, fileName] of cases) {
    await expect(page.locator(".desk-card", { hasText: fileName })).toBeVisible()
  }
})

test("countdown uses the current clock and recomputes for a new target", async ({
  page,
  request,
}) => {
  // Countdown reads ctx.now, so its answer must stay out of the prerender.
  const response = await request.get("/tools/countdown-timer")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-skeleton")
  expect(html).not.toContain("data-compute-result")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/countdown-timer")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Countdown")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("Time remaining")
  await expect(result).toContainText("Working days")

  await page.getByRole("textbox", { name: "Target date and time" }).fill("2999-01-01T00:00")
  await expect(result).toContainText("2999-01-01")
  await expect(result).toContainText("Time remaining")
  expect(await pipelineActivations(page)).toBe(0)
})

test("SemVer Calculator prerenders its comparison and bumps the next versions", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/semver-calculator")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("1.4.2-beta.1+build.42 &lt; 1.4.2")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/semver-calculator")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("SemVer Calculator")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("1.4.2-beta.1+build.42 < 1.4.2")
  await expect(result).toContainText("2.0.0")

  await page.getByRole("textbox", { name: "Version", exact: true }).fill("2.0.0")
  await page.getByRole("textbox", { name: "Compare with", exact: true }).fill("1.9.9")
  await expect(result).toContainText("2.0.0 > 1.9.9")
  await expect(result).toContainText("3.0.0")
  expect(await pipelineActivations(page)).toBe(0)
})

test("cURL Generator prerenders a safe command and updates it locally", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/curl-generator")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("curl -X POST")
  expect(html).toContain("--data-raw")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/curl-generator")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("cURL Generator")
  const result = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(result).toContainText("curl -X POST")
  await expect(result).toContainText("https://api.example.com/v1/messages")

  await page.getByRole("textbox", { name: "URL", exact: true }).fill("https://example.com/items")
  await page
    .getByRole("textbox", { name: "Body", exact: true })
    .fill('{"note":"say \'hi\'","shell":"$HOME"}')
  await expect(result).toContainText("https://example.com/items")
  await expect(result).toContainText("--data-raw")
  await expect(result).toContainText("say '\\''hi'\\''")
  expect(await pipelineActivations(page)).toBe(0)
})

test("CSV Delimiter Converter prerenders rows and switches delimiters locally", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/csv-delimiter-converter")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("Ada Lovelace")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/csv-delimiter-converter")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("CSV Delimiter Converter")
  const result = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(result).toContainText("name,role")
  await expect(result).toContainText("Ada Lovelace,Engineer,98")

  await page.getByRole("combobox", { name: "To delimiter" }).click()
  await page.getByRole("option", { name: "Semicolon", exact: true }).click()
  await expect(result).toContainText("name;role")
  await expect(result).toContainText("Ada Lovelace;Engineer;98")
  expect(await pipelineActivations(page)).toBe(0)
})

test("IP Address Converter prerenders address forms and converts locally", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/ip-converter")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("3232235786")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/ip-converter")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("IP Address Converter")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("192.168.1.10")
  await expect(result).toContainText("0xc0a8010a")

  await page.getByRole("textbox", { name: "IP address or CIDR" }).fill("10.0.0.1")
  await expect(result).toContainText("167772161")
  await expect(result).toContainText("0x0a000001")
  expect(await pipelineActivations(page)).toBe(0)
})

test("JSON Schema Generator prerenders a schema and infers a new one locally", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/json-schema")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("https://json-schema.org/draft/2020-12/schema")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/json-schema")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("JSON Schema Generator")
  const result = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(result).toContainText("https://json-schema.org/draft/2020-12/schema")

  await page.getByRole("textbox", { name: "JSON", exact: true }).fill('{"name":"Ada","age":36}')
  await expect(result).toContainText('"name"')
  await expect(result).toContainText('"integer"')
  await expect(result).toContainText('"required"')
  expect(await pipelineActivations(page)).toBe(0)
})

test("Markdown TOC Generator prerenders links and honours the heading depth", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/markdown-toc")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("[Contents](#contents)")
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/markdown-toc")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Markdown TOC Generator")
  const result = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(result).toContainText("[Field Notes](#field-notes)")

  await page
    .getByRole("textbox", { name: "Markdown or HTML", exact: true })
    .fill("# One\n\n## Two\n\n### Three")
  await page.getByRole("textbox", { name: "Deepest heading" }).fill("2")
  await expect(result).toContainText("[One](#one)")
  await expect(result).toContainText("[Two](#two)")
  await expect(result).not.toContainText("[Three](#three)")
  expect(await pipelineActivations(page)).toBe(0)
})

test("Dice Roller uses crypto randomness and updates without a pipeline", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/dice-roller")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-skeleton")
  expect(html).not.toContain("data-compute-result")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/dice-roller")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Dice Roller & Coin Flip")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("6d6")

  await page.getByRole("combobox", { name: "Die", exact: true }).click()
  await page.getByRole("option", { name: "d20", exact: true }).click()
  await expect(result).toContainText("6d20")
  expect(await pipelineActivations(page)).toBe(0)
})

test("HTML Minifier collapses block whitespace and keeps raw script content", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/html-minifier")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-result")
  expect(html).not.toContain("data-compute-skeleton")

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/html-minifier")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("HTML Minifier")
  const result = page.locator('[data-compute-result] [data-block-kind="code"]')

  await page
    .getByRole("textbox", { name: "Source", exact: true })
    .fill('<div>  <span>one</span> <span>two</span>  </div>\n<script>const x = "a  b";</script>')
  await expect(result).toContainText("<span>one</span> <span>two</span>")
  await expect(result).toContainText('<script>const x = "a  b";</script>')
  expect(await pipelineActivations(page)).toBe(0)
})

test("caption formatter tidies spacing and keeps the paragraph break", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/caption-formatter")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-result")
  expect(html).toContain("Big news: our summer sale starts Friday!")

  await page.goto("/tools/caption-formatter")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Caption Formatter")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("shop, and free local delivery.")

  await page.getByRole("textbox", { name: "Post text" }).fill("hello ,  world .\n\nsecond   line")
  await expect(result.locator('[data-block-kind="text"]')).toContainText("hello, world.")
  await expect(result.locator('[data-block-kind="text"]')).toContainText("second line")
  expect(await pipelineActivations(page)).toBe(0)
})

test("CSV to SQL writes one quoted INSERT per row and updates locally", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/csv-to-sql")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain('INSERT INTO "people"')
  expect(html).toContain("data-compute-result")

  await page.goto("/tools/csv-to-sql")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("CSV to SQL INSERT")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText(`VALUES ('Ada Lovelace', 'Engineer', '98')`)

  await page.getByRole("textbox", { name: "Source data" }).fill("name,note\nO'Reilly,it's fine")
  await expect(result).toContainText(`VALUES ('O''Reilly', 'it''s fine')`)
  expect(await pipelineActivations(page)).toBe(0)
})

test("JSON diff ignores key order and still reports a changed value", async ({ page, request }) => {
  const response = await request.get("/tools/json-diff")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-result")
  expect(html).toContain("JSON Diff")

  await page.goto("/tools/json-diff")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("JSON Diff")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText('+  "tools": 13')

  await page.getByRole("textbox", { name: "Original" }).fill('{"b":2,"a":1}')
  await page.getByRole("textbox", { name: "Revised" }).fill('{"a":1,"b":2}')
  await expect(result).toContainText("No differences after sorting JSON keys.")

  await page.getByRole("textbox", { name: "Revised" }).fill('{"a":1,"b":3}')
  await expect(result).toContainText('"b": 2')
  await expect(result).toContainText('"b": 3')
  await expect(result).toContainText("1 added · 1 removed")
  expect(await pipelineActivations(page)).toBe(0)
})

test("cheque writer spells an amount and switches currency", async ({ page, request }) => {
  const response = await request.get("/tools/amount-in-words")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("One Thousand Two Hundred Thirty-Four Dollars and 56/100")
  expect(html).toContain("data-compute-result")

  await page.goto("/tools/amount-in-words")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Amount in Words (Cheque Writer)")
  const result = page.locator("[data-compute-result]")

  await page.getByRole("textbox", { name: "Value" }).fill("1")
  await page.getByRole("combobox", { name: "Currency" }).click()
  await page.getByRole("option", { name: "Euros", exact: true }).click()
  await expect(result).toContainText("One Euro and 00/100")
  expect(await pipelineActivations(page)).toBe(0)
})

test("the barcode generator draws an EAN-13 SVG and follows the data field", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/ean-barcode")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-result")
  expect(html).toContain("4006381333931")

  await page.goto("/tools/ean-barcode")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("EAN-13 Barcode")
  const result = page.locator("[data-compute-result]")
  await expect(result.locator('[data-block-kind="svg"]')).toBeVisible()

  await page.getByRole("textbox", { name: "Data" }).fill("5901234123457")
  await expect(result).toContainText("5901234123457")
  await expect(result.locator('[data-block-kind="svg"]')).toBeVisible()
  expect(await pipelineActivations(page)).toBe(0)
})

test("the JavaScript playground runs inline code but still blocks eval", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/javascript-playground")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-result")
  expect(html).toContain("Hello from the offline playground")

  await page.goto("/tools/javascript-playground")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("JavaScript Playground")
  const frame = page.frameLocator('[data-compute-result] [data-block-kind="html"] iframe')
  await expect(frame.locator("#__liteutils_console")).toContainText(
    "Hello from the offline playground",
  )

  await page
    .getByRole("textbox", { name: "JavaScript" })
    .fill('console.log("playground e2e"); document.body.dataset.ran = "yes"')
  await expect(frame.locator("body")).toHaveAttribute("data-ran", "yes")
  await expect(frame.locator("#__liteutils_console")).toContainText("playground e2e")

  await page.getByRole("textbox", { name: "JavaScript" }).fill('eval("1 + 1")')
  await expect(frame.locator("#__liteutils_console")).toContainText("EvalError")
  expect(await pipelineActivations(page)).toBe(0)
})

test("the mock CSV generator follows the row count and seed", async ({ page, request }) => {
  const response = await request.get("/tools/mock-csv")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-result")
  expect(html).toContain("Hedy Allen")

  await page.goto("/tools/mock-csv")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Mock CSV Generator")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("11 lines")
  const codeLines = result.locator(".result-code-text")
  await expect(codeLines.first()).toHaveText("id,name,email,company,city,country,joined")
  const firstRow = await codeLines.nth(1).innerText()

  await page.getByRole("textbox", { name: "Rows" }).fill("3")
  await expect(result).toContainText("4 lines")
  await page.getByRole("textbox", { name: "Seed" }).fill("another-seed")
  await expect(codeLines.nth(1)).not.toHaveText(firstRow)
  expect(await pipelineActivations(page)).toBe(0)
})

test("the ASCII reference lists all codes and follows the filter", async ({ page, request }) => {
  const response = await request.get("/tools/ascii-table")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-result")
  expect(html).toContain("Latin capital letter A")
  expect(html).toContain("01111111")

  await page.goto("/tools/ascii-table")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("ASCII Table")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("Latin capital letter A")
  await page.getByRole("textbox", { name: "Filter" }).fill("0x41")
  await expect(result).toContainText("Latin capital letter A")
  await expect(result).toContainText("Matching")
  await page.getByRole("textbox", { name: "Filter" }).fill("tilde")
  await expect(result).toContainText("Tilde")
  await expect(result).not.toContainText("Latin capital letter A")
  expect(await pipelineActivations(page)).toBe(0)
})

test("the regex match extractor follows the pattern and reports its matches", async ({
  page,
  request,
}) => {
  const response = await request.get("/tools/regex-match-extractor")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("Matches")
  expect(html).toContain("data-compute-result")

  await page.goto("/tools/regex-match-extractor")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Regex Match Extractor")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("Matches")

  await page.getByRole("textbox", { name: "Pattern" }).fill("Katherine")
  await expect(result.locator('[data-block-kind="metric"]')).toContainText("1")
  await expect(result).toContainText("Katherine")
  expect(await pipelineActivations(page)).toBe(0)
})

test("the percentile calculator follows the pasted values", async ({ page, request }) => {
  const response = await request.get("/tools/percentile-calculator")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("P90 percentile")
  expect(html).toContain("data-compute-result")

  await page.goto("/tools/percentile-calculator")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Percentile Calculator")
  const result = page.locator("[data-compute-result]")

  await page.getByRole("textbox", { name: "Numbers" }).fill("1, 2, 3, 4")
  await expect(result.locator('[data-block-kind="metric"]')).toContainText("3.7")
  await expect(result.locator('[data-block-kind="metric"]')).toContainText("P90 percentile")
  expect(await pipelineActivations(page)).toBe(0)
})

test("Markdown to PDF downloads a real PDF from the compute action", async ({ page }) => {
  await page.goto("/tools/markdown-to-pdf")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Markdown to PDF")
  await expect(page.locator("[data-compute-result]")).toContainText("Document")

  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download PDF" }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe("document.pdf")
  const bytes = await downloadBytes(download)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
  expect(await pipelineActivations(page)).toBe(0)
})

test("the SVG viewer renders the source and reports its dimensions", async ({ page, request }) => {
  const response = await request.get("/tools/svg-tools")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("Elements")
  expect(html).toContain("data-compute-result")

  await page.goto("/tools/svg-tools")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("SVG Viewer")
  const result = page.locator("[data-compute-result]")
  await expect(result.locator('[data-block-kind="svg"]')).toBeVisible()

  await page
    .getByRole("textbox", { name: "SVG" })
    .fill(
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20"/></svg>',
    )
  await expect(result).toContainText("40 × 20")
  await expect(result).toContainText("No active content found")
  expect(await pipelineActivations(page)).toBe(0)
})

test("the EMI calculator reprices the same loan at a new amount", async ({ page, request }) => {
  const response = await request.get("/tools/emi-calculator")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("$1,798.65")

  await page.goto("/tools/emi-calculator")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("EMI Calculator")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("$1,798.65")

  await page.getByRole("textbox", { name: "Loan amount" }).fill("100000")
  await expect(result.locator('[data-block-kind="metric"]')).toContainText("$599.55")
  await expect(result).not.toContainText("$1,798.65")
  expect(await pipelineActivations(page)).toBe(0)
})

test("the vCard QR preset builds a contact payload from its fields", async ({ page, request }) => {
  const response = await request.get("/tools/vcard-qr")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("Contact card")
  expect(html).toContain("data-compute-result")

  await page.goto("/tools/vcard-qr")
  await waitForReady(page)
  await expect(page.locator("h1")).toHaveText("Contact QR Code (vCard)")
  const result = page.locator("[data-compute-result]")
  await expect(result.locator('[data-block-kind="svg"]')).toBeVisible()

  await page.getByRole("textbox", { name: "Full name" }).fill("Grace Hopper")
  await expect(result).toContainText("BEGIN:VCARD")
  await expect(result).toContainText("Grace Hopper")
  expect(await pipelineActivations(page)).toBe(0)
})

/**
 * Phase 8.2 Batch 7 compute tools. Timestamp Converter is nondeterministic
 * because UNIX Timestamp starts from now, so its HTML has a skeleton and the
 * answer is checked only after mount.
 */
const phase82Batch7ComputeCases: ReadonlyArray<BatchComputeCase> = [
  {
    slug: "clamp-generator",
    name: "CSS clamp() Generator",
    expected: "font-size: clamp(1rem, calc(0.714rem + 1.429vw), 2rem);",
    prerender: true,
  },
  {
    slug: "dpi-calculator",
    name: "DPI & Print Size",
    expected: "2,400 × 3,000 px",
    prerender: true,
  },
  {
    slug: "html-entities",
    name: "HTML Encoder",
    expected: "Ada",
    prerender: true,
  },
  {
    slug: "ratio-calculator",
    name: "Ratio Calculator",
    expected: "16 : 9",
    prerender: true,
  },
  {
    slug: "duplicate-word-finder",
    name: "Duplicate Word Finder",
    expected: "Repeated words",
    prerender: true,
  },
  {
    slug: "timestamp-converter",
    name: "Timestamp Converter",
    expected: "1700000000",
  },
  {
    slug: "tip-calculator",
    name: "Tip Calculator",
    expected: "$59.00",
    prerender: true,
  },
  {
    slug: "xml-formatter",
    name: "XML Formatter",
    expected: "Local First",
    prerender: true,
  },
]

for (const fixture of phase82Batch7ComputeCases) {
  test(`${fixture.name} is a compute page with a default answer`, async ({ page, request }) => {
    if (fixture.prerender === true) {
      const response = await request.get(`/tools/${fixture.slug}`)
      expect(response.ok()).toBe(true)
      const html = await response.text()
      expect(html).toContain(fixture.expected)
      expect(html).toContain("data-compute-result")
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await expect(page.locator("h1")).toHaveText(fixture.name)
    await expect(page.locator("[data-compute-result]")).toContainText(fixture.expected)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

const phase82Batch7Interactions: ReadonlyArray<BatchTwoInteraction> = [
  {
    slug: "clamp-generator",
    name: "CSS clamp() Generator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Minimum size" }).fill("20")
    },
    expected: "calc(1.036rem + 1.071vw)",
  },
  {
    slug: "dpi-calculator",
    name: "DPI & Print Size",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Print width" }).fill("4")
    },
    expected: "1,200 × 3,000 px",
  },
  {
    slug: "html-entities",
    name: "HTML Encoder",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Text", exact: true }).fill("<b>Tom & Jerry</b>")
    },
    expected: "&lt;b&gt;Tom &amp; Jerry&lt;/b&gt;",
  },
  {
    slug: "ratio-calculator",
    name: "Ratio Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "A", exact: true }).fill("16")
      await page.getByRole("textbox", { name: "B", exact: true }).fill("9")
      await page.getByRole("textbox", { name: "C", exact: true }).fill("32")
    },
    expected: "32 : 18",
  },
  {
    slug: "duplicate-word-finder",
    name: "Duplicate Word Finder",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Text", exact: true }).fill("one one two three")
    },
    expected: "one",
  },
  {
    slug: "timestamp-converter",
    name: "Timestamp Converter",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Timestamp or date" }).fill("0")
    },
    expected: "1970-01-01T00:00:00.000Z",
  },
  {
    slug: "tip-calculator",
    name: "Tip Calculator",
    change: async (page) => {
      await page.getByRole("textbox", { name: "Bill", exact: true }).fill("100")
    },
    expected: "$118.00",
  },
  {
    slug: "xml-formatter",
    name: "XML Formatter",
    change: async (page) => {
      await page
        .getByRole("textbox", { name: "XML", exact: true })
        .fill("<root><a>1</a><b>2</b></root>")
    },
    expected: "<a>1</a>",
    check: async (result) => {
      await expect(result).toContainText("<b>2</b>")
    },
  },
]

for (const fixture of phase82Batch7Interactions) {
  test(`${fixture.name} updates from a field change`, async ({ page }) => {
    await page.goto(`/tools/${fixture.slug}`)
    await waitForReady(page)
    await fixture.change(page)
    const result = page.locator("[data-compute-result]")
    await expect(result).toContainText(fixture.expected)
    if (fixture.check !== undefined) await fixture.check(result)
    expect(await pipelineActivations(page)).toBe(0)
  })
}

test("timestamp pages keep the live answer out of the prerendered HTML", async ({ request }) => {
  const response = await request.get("/tools/timestamp-converter")
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain("data-compute-skeleton")
  expect(html).not.toContain("data-compute-result")
})
