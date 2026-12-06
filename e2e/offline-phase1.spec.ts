import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

interface Manifest {
  slug: string
  primaryCategory: string
}

interface Catalog {
  tools: Array<Manifest>
}

interface IndexEntry {
  slug: string
  kind: string
  legacySlugs?: ReadonlyArray<string>
}

const PHASE_ONE_SLUGS = [
  "unit-converter",
  "timezone-converter",
  "number-base-converter",
  "roman-numeral-converter",
  "fuel-economy-converter",
  "typography-converter",
  "loan-calculator",
  "compound-interest",
  "savings-goal",
  "tip-split",
  "salary-calculator",
  "vat-calculator",
  "recipe-scaler",
  "baking-pan-converter",
  "ingredient-converter",
  "coffee-ratio",
  "sourdough-hydration",
  "pizza-dough",
  "bmi-calculator",
  "tdee-calculator",
  "macro-calculator",
  "pace-calculator",
  "one-rep-max",
  "sleep-calculator",
] as const

const catalog: Catalog = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/catalog.json"), "utf8"),
)
const index: IndexEntry[] = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/generated/index.json"), "utf8"),
)
const computeSlugs = new Set(
  index.filter((entry) => entry.kind === "compute").map((entry) => entry.slug),
)

const toolBySlug = new Map(catalog.tools.map((tool) => [tool.slug, tool]))
// A renamed page keeps the frozen manifest under its old slug. Resolve it by
// the generated index so the offline check can visit the current URL.
for (const entry of index) {
  const legacyTool = (entry.legacySlugs ?? [])
    .map((legacySlug) => toolBySlug.get(legacySlug))
    .find((tool) => tool !== undefined)
  if (legacyTool !== undefined) toolBySlug.set(entry.slug, legacyTool)
}

// One saved recipe per Phase 1 drawer proves that recipes, not only tool
// pages, survive airplane mode after the shell has been installed.
const PHASE_ONE_RECIPES = [
  { name: "Offline Everyday", slug: "unit-converter", filename: "everyday.txt" },
  { name: "Offline Ledger", slug: "loan-calculator", filename: "ledger.txt" },
  { name: "Offline Kitchen", slug: "recipe-scaler", filename: "kitchen.txt" },
  { name: "Offline Body", slug: "bmi-calculator", filename: "body.txt" },
] as const

const buildRecipe = async (
  page: import("@playwright/test").Page,
  recipe: (typeof PHASE_ONE_RECIPES)[number],
): Promise<void> => {
  await page.getByRole("button", { name: "New" }).click()
  await page.getByTestId("recipe-name").fill(recipe.name)
  await page.getByLabel("Step 1 tool").selectOption(recipe.slug)
  await page.getByTestId("add-output-step").click()
  await page.getByTestId("recipe-output-name-1").fill(recipe.filename)
  await page.getByTestId("save-recipe").click()
  await expect(page.locator(".recipe-link", { hasText: recipe.name })).toBeVisible()
}

test("airplane mode runs every Phase 1 tool and its drawer recipe", async ({ page, context }) => {
  test.setTimeout(360_000)

  // Install the shell and wait for the Phase 1 pages to be precached. The
  // registration is deferred until load, so ready may take a few seconds.
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 20_000,
    })
    .toBe(true)

  // Save one recipe per Phase 1 drawer while still online, then warm each
  // tool page. Phase 5 caches tool pages on first use; the JS chunks are
  // precached with the shell.
  await page.goto("/recipes")
  for (const recipe of PHASE_ONE_RECIPES) {
    await buildRecipe(page, recipe)
  }
  for (const slug of PHASE_ONE_SLUGS) {
    await page.goto(`/tools/${slug}`)
    if (computeSlugs.has(slug)) {
      await expect(page.locator("[data-compute-host]")).toBeVisible()
    } else {
      await expect(page.getByTestId("run-tool")).toBeVisible()
    }
  }

  await context.setOffline(true)
  try {
    for (const slug of PHASE_ONE_SLUGS) {
      const tool = toolBySlug.get(slug)
      expect(tool, `${slug} is missing from the catalog`).toBeDefined()
      await test.step(`${tool?.primaryCategory} / ${slug}`, async () => {
        await page.goto(`/tools/${slug}`)
        await expect(page.locator("h1")).toBeVisible()
        if (computeSlugs.has(slug)) {
          const result = page.locator("[data-compute-result]")
          await expect(result).toBeVisible()
          expect((await result.innerText()).trim().length).toBeGreaterThan(2)
          if (slug === "compound-interest") {
            const metric = result.locator('[data-block-kind="metric"]')
            await expect(metric).toContainText("$144,572.72")
            await page.getByRole("textbox", { name: "Annual interest rate" }).fill("8")
            await expect(metric).not.toContainText("$144,572.72")
          }
          return
        }
        await page.getByTestId("use-example").click()
        await page.getByTestId("run-tool").click()
        const result = page.getByTestId("tool-result")
        await expect(result).toBeVisible({ timeout: 30_000 })
        expect((await result.innerText()).trim().length).toBeGreaterThan(2)
      })
    }

    await page.goto("/recipes")
    for (const recipe of PHASE_ONE_RECIPES) {
      await test.step(`recipe / ${recipe.name}`, async () => {
        await page.locator(".recipe-link", { hasText: recipe.name }).click()
        await page.getByTestId("recipe-input").fill("200g flour\n400g tomatoes")
        await page.getByTestId("run-recipe").click()
        await expect(page.locator(".recipe-log .log-done")).toHaveCount(2, {
          timeout: 60_000,
        })
        await expect(page.getByTestId("recipe-output")).toHaveAttribute("download", recipe.filename)
      })
    }
  } finally {
    await context.setOffline(false)
  }
})
