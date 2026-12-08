import { expect, test, type Download, type Locator, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

test.use({ serviceWorkers: "block" })
test.setTimeout(180_000)

const PDF_EMAILS = readFileSync(path.resolve("e2e/fixtures/pdf-emails.pdf"))

const codeText = async (locator: Locator): Promise<string> =>
  (await locator.locator("code").allInnerTexts()).join("\n")

const downloadBytes = async (download: Download): Promise<Buffer> => {
  const stream = await download.createReadStream()
  if (stream === null) throw new Error("The download did not expose a stream.")
  const chunks: Array<Buffer> = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}

const sample = async (page: Page): Promise<void> => {
  // The sample button is server-rendered; wait for hydration before the first
  // client-side click so a slow page load cannot swallow it.
  await page.waitForLoadState("networkidle")
  await page.getByTestId("job-sample").click()
  await expect(page.getByTestId("job-file")).toHaveCount(1)
}

const runJob = async (page: Page): Promise<void> => {
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 120_000 })
}

const workspaceSample = async (page: Page): Promise<void> => {
  await page.waitForLoadState("networkidle")
  await page.getByTestId("workspace-sample").click()
}

const runWorkspace = async (page: Page): Promise<void> => {
  await page.getByTestId("workspace-action-export").click()
  await expect(page.getByTestId("workspace-result")).toBeVisible({ timeout: 120_000 })
}

test("PDF to HTML renders one escaped section per page", async ({ page }) => {
  await page.goto("/tools/pdf-to-html")
  await sample(page)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("Page 1")
  await expect(result).toContainText("Page 3")
  await expect(
    page.frameLocator('[data-testid="job-result"] [data-block-kind="html"] iframe').locator("body"),
  ).toContainText("Liteutils sample invoice")
  await expect(result.locator('[data-block-kind="code"]')).toContainText("<article")
})

test("PDF page operations rotate and duplicate", async ({ page }) => {
  await page.goto("/tools/pdf-rotate")
  await sample(page)
  await page.getByRole("textbox", { name: "Pages" }).fill("1-2")
  await runJob(page)
  const rotated = page.getByTestId("job-result")
  await expect(rotated).toContainText("Rotated pages 1-2 by 90°")
  await expect(rotated.locator('[data-block-kind="file"]').first()).toContainText(
    "sample-rotated.pdf",
  )

  await page.goto("/tools/pdf-duplicate")
  await sample(page)
  await page.getByRole("textbox", { name: "Pages" }).fill("1")
  await runJob(page)
  const duplicated = page.getByTestId("job-result")
  await expect(duplicated).toContainText("Duplicated page 1")
  await expect(duplicated.locator('[data-block-kind="file"]').first()).toContainText(
    "sample-duplicated.pdf",
  )
})

test("Delete Pages removes the named pages", async ({ page }) => {
  await page.goto("/tools/pdf-delete-pages")
  await sample(page)
  await page.getByRole("textbox", { name: "Ranges" }).fill("2")
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("Removed page 2")
  await expect(result.locator('[data-block-kind="file"]').first()).toContainText(
    "sample-pages-1-3.pdf",
  )
})

test("PDF to Text extracts the sample text layer", async ({ page }) => {
  await page.goto("/tools/pdf-to-text")
  await sample(page)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result.locator('[data-block-kind="code"]')).toContainText("Liteutils sample invoice")
  await expect(result).toContainText("Pages extracted")
  await expect(result).toContainText("3")
})

test("PDF Annotator adds a note to the selected pages", async ({ page }) => {
  await page.goto("/tools/pdf-annotate")
  await sample(page)
  await page.getByRole("textbox", { name: "Note" }).fill("Reviewed by Ada")
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("Added a note")
  await expect(result.locator('[data-block-kind="file"]').first()).toContainText("annotated.pdf")
})

test("PDF Presentation turns pages with the controls", async ({ page }) => {
  await page.goto("/tools/pdf-presentation")
  await workspaceSample(page)
  await expect(page.getByTestId("workspace-slide-image")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("workspace-slide-number")).toHaveText("1 / 3")
  await page.getByTestId("workspace-slide-next").click()
  await expect(page.getByTestId("workspace-slide-number")).toHaveText("2 / 3")
  await page.getByTestId("workspace-slide-last").click()
  await expect(page.getByTestId("workspace-slide-number")).toHaveText("3 / 3")
  await expect(page.getByTestId("workspace-action-fullscreen")).toBeEnabled()
})

test("Reorder Pages opens the organizer and exports the preset name", async ({ page }) => {
  await page.goto("/tools/pdf-reorder")
  await workspaceSample(page)
  await expect(page.getByTestId("workspace-page")).toHaveCount(3)
  await runWorkspace(page)
  const result = page.getByTestId("workspace-result")
  await expect(result.locator('[data-block-kind="file"]').first()).toContainText("reordered.pdf")
})

test("PDF Editor places a note, rotates a page and exports", async ({ page }) => {
  await page.goto("/tools/pdf-editor")
  await workspaceSample(page)
  await expect(page.getByTestId("workspace-editor-page-0")).toBeVisible({ timeout: 60_000 })
  const preview = page.getByTestId("workspace-editor-preview")
  await expect(preview).toBeVisible({ timeout: 60_000 })
  await preview.click({ position: { x: 80, y: 80 } })
  await expect(
    page.getByTestId("workspace-pdf-editor").getByText("Page 1 · Reviewed"),
  ).toBeVisible()
  await page.getByTestId("workspace-editor-rotate").click()
  await expect(page.getByTestId("workspace-editor-page-0")).toContainText("90°")
  await runWorkspace(page)
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("edited.pdf")
  await expect(result).toContainText("Notes")
})

test("PDF Studio duplicates a page and combines the visible order", async ({ page }) => {
  await page.goto("/tools/pdf-studio")
  await workspaceSample(page)
  await expect(page.getByTestId("workspace-studio-page-0")).toBeVisible({ timeout: 60_000 })
  await page.getByTestId("workspace-studio-page-0").click()
  await page.getByTestId("workspace-studio-duplicate").click()
  await expect(page.getByTestId("workspace-studio-page-3")).toBeVisible()
  await runWorkspace(page)
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("studio.pdf")
  await expect(result).toContainText("Output pages")
})

test("Extract Emails and Extract URLs read the shared text field", async ({ page }) => {
  await page.goto("/tools/extract-emails")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const emails = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(emails).toContainText("ada@example.com")
  await page.getByRole("textbox", { name: "Text", exact: true }).fill("hello@example.org")
  await expect.poll(() => codeText(emails)).toBe("hello@example.org")

  await page.goto("/tools/extract-urls")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  await expect(page.locator('[data-compute-result] [data-block-kind="code"]')).toContainText(
    "https://example.com/a?b=1",
  )
})

test("Remove Empty Lines and Trim Whitespace expose the dedicated cleanups", async ({ page }) => {
  await page.goto("/tools/remove-empty-lines")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const emptyLines = page.locator('[data-compute-result] [data-block-kind="code"]')
  await page.getByRole("textbox", { name: "Text" }).fill("alpha\n\nbeta")
  await expect.poll(() => codeText(emptyLines)).toBe("alpha\nbeta")

  await page.goto("/tools/trim-whitespace")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const trimmed = page.locator('[data-compute-result] [data-block-kind="code"]')
  await page.getByRole("textbox", { name: "Text" }).fill("  alpha  \n\tbeta\t")
  await expect.poll(() => codeText(trimmed)).toBe("alpha\nbeta")
})

test("Line Numbers and Reverse Lines share the line editor", async ({ page }) => {
  await page.goto("/tools/line-numbers")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const numbered = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(numbered).toContainText("1. pear")
  await page.getByRole("textbox", { name: "Lines" }).fill("a\nb")
  await expect.poll(() => codeText(numbered)).toBe("1. a\n2. b")

  await page.goto("/tools/reverse-lines")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  await expect
    .poll(() => codeText(page.locator('[data-compute-result] [data-block-kind="code"]')))
    .toBe("cherry\nbanana\napple\npear")
})

test("Shuffle Lines produces a randomized list and reshuffles on change", async ({ page }) => {
  await page.goto("/tools/shuffle-lines")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  const first = await codeText(code)
  expect(first.split("\n")).toHaveLength(5)
  await page.getByRole("textbox", { name: "Lines" }).fill("a\nb\nc")
  await expect.poll(() => codeText(code)).not.toBe(first)
  expect((await codeText(code)).split("\n").sort()).toEqual(["a", "b", "c"])
})

test("Smart Quotes straightens quotes and leaves dashes alone by default", async ({ page }) => {
  await page.goto("/tools/smart-quotes")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(code).toContainText('"Lemon tart"')
  await expect(code).toContainText("\u2014")
  await page.getByRole("textbox", { name: "Text" }).fill("\u201CHello\u201D")
  await expect.poll(() => codeText(code)).toBe('"Hello"')
})

test("Strip HTML Tags removes markup and scripts", async ({ page }) => {
  await page.goto("/tools/strip-html-tags")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(code).toContainText("Field Notes")
  await page
    .getByRole("textbox", { name: "HTML" })
    .fill("<h1>Hello</h1><script>hidden()</script><p>A &amp; B</p>")
  await expect(code).toContainText("Hello")
  await expect(code).toContainText("A & B")
  await expect(code).not.toContainText("hidden()")
})

test("Markdown Editor keeps the source and sanitises the preview", async ({ page }) => {
  await page.goto("/tools/markdown-editor")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(code).toContainText("# Field Notes")
  const preview = page
    .frameLocator('[data-compute-result] [data-block-kind="html"] iframe')
    .locator("body")
  await expect(preview).toContainText("Field Notes")
  await page.getByRole("textbox", { name: "Markdown" }).fill("<script>alert(1)</script>")
  await expect(preview).toContainText("<script>alert(1)</script>")
})

test("the PDF email extractor recipe reads a PDF and lists its addresses", async ({ page }) => {
  const sitemap = readFileSync(path.resolve("apps/web/public/sitemap.xml"), "utf8")
  expect(sitemap).toContain("<loc>https://liteutils.site/recipes/pdf-email-extractor</loc>")
  await page.goto("/recipes/pdf-email-extractor")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  const steps = page.locator("section[aria-labelledby='recipe-steps'] li")
  await expect(steps).toHaveCount(2)
  await expect(steps.nth(0)).toContainText("PDF to Text")
  await expect(steps.nth(1)).toContainText("Extract Emails")
  await page.getByTestId("recipe-run-file-input").setInputFiles({
    name: "pdf-emails.pdf",
    mimeType: "application/pdf",
    buffer: PDF_EMAILS,
  })
  await page.getByTestId("recipe-run-button").click()
  await expect(page.getByTestId("recipe-run-result")).toBeVisible({ timeout: 120_000 })
  const result = page.getByTestId("recipe-run-result")
  await expect(result).toContainText("ada@example.com")
  await expect(result).toContainText("grace@navy.mil")
  await expect(result).toContainText("support@example.org")
  const download = page.waitForEvent("download")
  await page.getByTestId("recipe-run-download").click()
  const bytes = await downloadBytes(await download)
  expect(bytes.toString("utf8")).toContain("ada@example.com")
})
