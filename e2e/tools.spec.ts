import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

interface Manifest {
  slug: string
  name: string
  primaryCategory: string
  inputMode: string
  sample?: string
  fields: Array<{ id: string; type: string; defaultValue?: string }>
  exampleInput: Record<string, unknown>
}

const catalog: { tools: Array<Manifest> } = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/catalog.json"), "utf8"),
)

test.use({ serviceWorkers: "block" })

const textTools = catalog.tools.filter(
  (tool) =>
    (tool.inputMode === "text" || tool.inputMode === "none") && tool.slug !== "voice-recorder",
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
