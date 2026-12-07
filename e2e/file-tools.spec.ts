import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

interface Manifest {
  slug: string
  name: string
  primaryCategory: string
  inputMode: string
  sample?: string
}

interface IndexEntry {
  slug: string
  kind: string
}

const catalog: { tools: Array<Manifest> } = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/catalog.json"), "utf8"),
)
const index: IndexEntry[] = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/generated/index.json"), "utf8"),
)
const newHostSlugs = new Set(
  index
    .filter((entry) => entry.kind !== "legacy" && entry.kind !== "recipe")
    .map((entry) => entry.slug),
)

test.use({ serviceWorkers: "block" })

const fileTools = catalog.tools.filter(
  (tool) => tool.inputMode.includes("files") && !newHostSlugs.has(tool.slug),
)
const TWO_FILES = new Set(["pdf-merge", "pdf-compare", "image-compare", "file-compare"])

for (const tool of fileTools) {
  test(`${tool.primaryCategory} / ${tool.slug} runs its sample`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.goto(`/tools/${tool.slug}`)
    const copies = TWO_FILES.has(tool.slug) ? 2 : 1
    for (let index = 0; index < copies; index += 1) {
      await page.getByTestId("use-example").click()
      await expect(page.locator(".staged-list li")).toHaveCount(index + 1)
    }
    await page.getByTestId("run-tool").click()
    await expect(page.locator('[data-testid="tool-result"], .output-list a').first()).toBeVisible({
      timeout: 150_000,
    })
    const error = await page.locator(".tool-error").count()
    expect(error, `${tool.slug} surfaced an error`).toBe(0)
  })
}

test("qr-scanner actually decodes its generated sample", async ({ page }) => {
  await page.goto("/tools/qr-scanner")
  await page
    .locator('[data-field-path="payload"] input')
    .fill("https://liteutils.site/liteutils-qr-sample")
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText(
    "https://liteutils.site/liteutils-qr-sample",
    { timeout: 60_000 },
  )
})
