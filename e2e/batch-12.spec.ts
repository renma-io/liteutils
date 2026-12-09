import { expect, test, type Page } from "@playwright/test"

test.use({ serviceWorkers: "block" })

const computeReady = async (page: Page): Promise<void> => {
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
}

const metric = (page: Page) =>
  page.locator('[data-compute-result] [data-block-kind="metric"]').first()

const result = (page: Page) => page.locator("[data-compute-result]")

const downloadPdf = async (page: Page): Promise<string> => {
  const downloadPromise = page.waitForEvent("download")
  await result(page).getByRole("button", { name: "Download PDF" }).click()
  const download = await downloadPromise
  return download.suggestedFilename()
}

test("Simple Bill Generator builds and downloads a bill", async ({ page, request }) => {
  await page.goto("/tools/bill-generator")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Simple Bill Generator")
  await expect(metric(page)).toContainText("$900.00")
  const html = await (await request.get("/tools/bill-generator")).text()
  expect(html).toContain("BILL BILL-104")
  expect(html).toContain("Bill to")
  await page.getByRole("textbox", { name: "Tax", exact: true }).fill("10")
  await expect(metric(page)).toContainText("$990.00")
  expect(await downloadPdf(page)).toBe("bill-bill-104.pdf")
})

test("Credit Note builds and downloads a credit note", async ({ page, request }) => {
  await page.goto("/tools/credit-note")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Credit Note")
  await expect(metric(page)).toContainText("$75.00")
  const html = await (await request.get("/tools/credit-note")).text()
  expect(html).toContain("CREDIT NOTE CN-104")
  expect(html).toContain("Credit to")
  await page.getByRole("textbox", { name: "Tax", exact: true }).fill("10")
  await expect(metric(page)).toContainText("$82.50")
  expect(await downloadPdf(page)).toBe("credit-note-cn-104.pdf")
})

test("Expense Report totals rows and downloads a report", async ({ page, request }) => {
  await page.goto("/tools/expense-report")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Expense Report")
  await expect(metric(page)).toContainText("$418.40")
  const html = await (await request.get("/tools/expense-report")).text()
  expect(html).toContain("EXPENSE REPORT EXP-104")
  expect(html).toContain("Submitted by")
  await page.getByRole("textbox", { name: "Qty", exact: true }).first().fill("2")
  await expect(metric(page)).toContainText("$504.80")
  expect(await downloadPdf(page)).toBe("expense-report-exp-104.pdf")
})

test("Timesheet to Invoice turns hours into an invoice PDF", async ({ page, request }) => {
  await page.goto("/tools/invoice-hours")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Timesheet to Invoice")
  await expect(metric(page)).toContainText("$3,315.00")
  const html = await (await request.get("/tools/invoice-hours")).text()
  expect(html).toContain("INVOICE INV-204")
  expect(html).toContain("Hours worked")
  await expect(result(page)).toContainText("Hours")
  await page.getByRole("textbox", { name: "Tax", exact: true }).fill("10")
  await expect(metric(page)).toContainText("$3,646.50")
  expect(await downloadPdf(page)).toBe("invoice-inv-204.pdf")
})

test("Proforma Invoice builds and downloads a proforma", async ({ page, request }) => {
  await page.goto("/tools/proforma-invoice")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Proforma Invoice")
  await expect(metric(page)).toContainText("$3,300.00")
  const html = await (await request.get("/tools/proforma-invoice")).text()
  expect(html).toContain("PROFORMA INVOICE PI-104")
  expect(html).toContain("Bill to")
  await page.getByRole("textbox", { name: "Tax", exact: true }).fill("10")
  await expect(metric(page)).toContainText("$3,630.00")
  expect(await downloadPdf(page)).toBe("proforma-invoice-pi-104.pdf")
})

test("Purchase Order Generator builds and downloads an order", async ({ page, request }) => {
  await page.goto("/tools/purchase-order")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Purchase Order Generator")
  await expect(metric(page)).toContainText("$402.00")
  const html = await (await request.get("/tools/purchase-order")).text()
  expect(html).toContain("PURCHASE ORDER PO-104")
  expect(html).toContain("Vendor")
  await page.getByRole("textbox", { name: "Tax", exact: true }).fill("10")
  await expect(metric(page)).toContainText("$442.20")
  expect(await downloadPdf(page)).toBe("purchase-order-po-104.pdf")
})

test("Packing Slip counts whole units and downloads a slip", async ({ page, request }) => {
  await page.goto("/tools/packing-slip")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Packing Slip")
  await expect(metric(page)).toContainText("184")
  const html = await (await request.get("/tools/packing-slip")).text()
  expect(html).toContain("PACKING SLIP PS-104")
  expect(html).toContain("Ship to")
  await page.getByRole("textbox", { name: "Qty", exact: true }).first().fill("30")
  await expect(metric(page)).toContainText("190")
  expect(await downloadPdf(page)).toBe("packing-slip-ps-104.pdf")
})

test("CPC Calculator updates the cost per click", async ({ page }) => {
  await page.goto("/tools/cpc-calculator")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("CPC Calculator")
  await expect(metric(page)).toContainText("$20.00")
  await page.getByRole("textbox", { name: "Ad spend", exact: true }).fill("2000")
  await expect(metric(page)).toContainText("$40.00")
})

test("CPM Calculator updates the cost per 1,000 impressions", async ({ page }) => {
  await page.goto("/tools/cpm-calculator")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("CPM Calculator")
  await expect(metric(page)).toContainText("$50.00")
  await page.getByRole("textbox", { name: "Impressions", exact: true }).fill("40000")
  await expect(metric(page)).toContainText("$25.00")
})

test("CTR Calculator updates the click-through rate", async ({ page }) => {
  await page.goto("/tools/ctr-calculator")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("CTR Calculator")
  await expect(metric(page)).toContainText("0.25%")
  await page.getByRole("textbox", { name: "Clicks", exact: true }).fill("100")
  await expect(metric(page)).toContainText("0.5%")
})

test("ROAS Calculator updates the return on ad spend", async ({ page }) => {
  await page.goto("/tools/roas-calculator")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("ROAS Calculator")
  await expect(metric(page)).toContainText("4×")
  await page.getByRole("textbox", { name: "Revenue from ads", exact: true }).fill("2000")
  await expect(metric(page)).toContainText("2×")
})

test("Conversion Rate Calculator updates the conversion rate", async ({ page }) => {
  await page.goto("/tools/conversion-rate")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Conversion Rate Calculator")
  await expect(metric(page)).toContainText("8%")
  await page.getByRole("textbox", { name: "Conversions", exact: true }).fill("5")
  await expect(metric(page)).toContainText("10%")
})

test("Break-even Calculator moves the break-even point with fixed costs", async ({ page }) => {
  await page.goto("/tools/break-even-calculator")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Break-even Calculator")
  await expect(metric(page)).toContainText("334")
  await page.getByRole("textbox", { name: "Fixed costs", exact: true }).fill("15000")
  await expect(metric(page)).toContainText("500")
})

test("Commission Calculator splits the commission", async ({ page }) => {
  await page.goto("/tools/commission-calculator")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Commission Calculator")
  await expect(metric(page)).toContainText("$250.00")
  await page.getByRole("textbox", { name: "Agent split", exact: true }).fill("60")
  await expect(result(page)).toContainText("$150.00")
  await page.getByRole("textbox", { name: "Sale amount", exact: true }).fill("10000")
  await expect(metric(page)).toContainText("$500.00")
})

test("Markup Calculator raises the selling price with markup", async ({ page }) => {
  await page.goto("/tools/markup-calculator")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Markup Calculator")
  await expect(metric(page)).toContainText("$90.00")
  await page.getByRole("textbox", { name: "Markup", exact: true }).fill("100")
  await expect(metric(page)).toContainText("$120.00")
})

test("Revenue Calculator subtracts refunds from gross revenue", async ({ page }) => {
  await page.goto("/tools/revenue-calculator")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Revenue Calculator")
  await expect(metric(page)).toContainText("$10,000.00")
  await page.getByRole("textbox", { name: "Refunds and credits", exact: true }).fill("500")
  await expect(metric(page)).toContainText("$9,500.00")
})

const BATCH_12_PAGES = [
  ["bill-generator", "Simple Bill Generator"],
  ["credit-note", "Credit Note"],
  ["expense-report", "Expense Report"],
  ["invoice-hours", "Timesheet to Invoice"],
  ["proforma-invoice", "Proforma Invoice"],
  ["purchase-order", "Purchase Order Generator"],
  ["packing-slip", "Packing Slip"],
  ["cpc-calculator", "CPC Calculator"],
  ["cpm-calculator", "CPM Calculator"],
  ["ctr-calculator", "CTR Calculator"],
  ["roas-calculator", "ROAS Calculator"],
  ["conversion-rate", "Conversion Rate Calculator"],
  ["break-even-calculator", "Break-even Calculator"],
  ["commission-calculator", "Commission Calculator"],
  ["markup-calculator", "Markup Calculator"],
  ["revenue-calculator", "Revenue Calculator"],
] as const

test("every Batch 12 page keeps the shell contract at 1440 and 390", async ({ page }) => {
  test.setTimeout(420_000)
  for (const width of [1440, 390] as const) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
    for (const [slug, name] of BATCH_12_PAGES) {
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
