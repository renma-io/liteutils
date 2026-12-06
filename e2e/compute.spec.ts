import { expect, test, type Locator, type Page } from "@playwright/test"

test.use({ serviceWorkers: "block" })

const pipelineActivations = async (page: Page): Promise<number> =>
  page.evaluate(() => {
    const audit = window as Window & { __liteutilsPipelineActivations?: number }
    return audit.__liteutilsPipelineActivations ?? 0
  })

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
    // The shell's favicon can be fetched independently of the host; a field
    // change must not issue any request of its own.
    if (!request.url().endsWith("/favicon.svg")) requests.push(request.url())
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
