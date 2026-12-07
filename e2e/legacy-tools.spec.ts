import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * The last frozen no-input row is the voice-recorder workspace; its kind-
 * specific suite replaces this file in Phase 8. Every text/no-input job and
 * compute page now has a new host, so only legacy workspaces remain here.
 */

interface Manifest {
  slug: string
  name: string
  primaryCategory: string
  inputMode: string
  sample?: string
  fields: Array<{ id: string; type: string; defaultValue?: string }>
  exampleInput: Record<string, unknown>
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
const redirectedToolSlugs = new Set(
  readFileSync(path.resolve("apps/web/public/_redirects"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split(" ")[0] ?? "")
    .filter((from) => from.startsWith("/tools/"))
    .map((from) => from.slice("/tools/".length)),
)

test.use({ serviceWorkers: "block" })

const textTools = catalog.tools.filter(
  (tool) =>
    (tool.inputMode === "text" || tool.inputMode === "none") &&
    !newHostSlugs.has(tool.slug) &&
    !redirectedToolSlugs.has(tool.slug),
)

for (const tool of textTools) {
  test(`${tool.primaryCategory} / ${tool.slug} runs its example`, async ({ page }) => {
    await page.goto(`/tools/${tool.slug}`)
    await page.getByTestId("use-example").click()
    await page.getByTestId("run-tool").click()
    const result = page.getByTestId("tool-result")
    await expect(result).toBeVisible({ timeout: 25_000 })
    const text = await result.innerText()
    expect(text.trim().length, `${tool.slug} returned an empty receipt`).toBeGreaterThan(2)
  })
}
