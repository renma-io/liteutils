import { expect, test } from "@playwright/test"
import { CATEGORIES } from "@liteutils/domain"
import { readFileSync } from "node:fs"
import path from "node:path"

interface IndexEntry {
  slug: string
  name: string
  description: string
  category: string
  alsoIn?: string[]
  kind: string
  impl: string
  accepts?: string[]
  acceptsMin?: number
}

interface Manifest {
  slug: string
  name: string
  description: string
  example: string
  faq: { question: string; answer: string }
  primaryCategory: string
  inputMode: string
  sample?: string
  fields: Array<{ id: string; type: string; defaultValue?: string }>
  exampleInput: Record<string, unknown>
}

interface Catalog {
  categories: Array<{ id: string; name: string; tagline: string }>
  tools: Array<Manifest>
}

test.use({ serviceWorkers: "block" })

const index: IndexEntry[] = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/generated/index.json"), "utf8"),
)
const legacy: Catalog = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/catalog.json"), "utf8"),
)
const legacyBySlug = new Map(legacy.tools.map((tool) => [tool.slug, tool]))
const toolIndex = index.filter((entry) => entry.kind !== "recipe")
const recipeIndex = index.filter((entry) => entry.kind === "recipe")

test("home presents the desk and every ADR 0005 category", async ({ page }) => {
  const response = await page.goto("/")
  expect(response?.status()).toBe(200)
  await expect(page.locator("h1")).toContainText("Put it on the desk")
  await expect(page.locator(".drawer-card")).toHaveCount(CATEGORIES.length)
  await expect(page.locator(".privacy-stamp").first()).toContainText("0 REQUESTS")
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    "content",
    /connect-src 'none'/,
  )
  await expect(page).toHaveTitle(/Liteutils/)
})

test("in-app navigation updates the URL, page, and title", async ({ page }) => {
  await page.goto("/")
  await page.locator(".drawer-card").first().click()

  await expect(page).toHaveURL(/\/category\/images\/?$/)
  await expect(page.locator("h1")).toHaveText("Images")
  await expect(page).toHaveTitle(/Images tools/)

  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator("h1")).toContainText("Put it on the desk")
})

test("every category page lists exactly the tools in the generated index", async ({ page }) => {
  for (const category of CATEGORIES) {
    await test.step(category.name, async () => {
      const count = toolIndex.filter(
        (entry) => entry.category === category.id || (entry.alsoIn ?? []).includes(category.id),
      ).length
      const response = await page.goto(`/category/${category.id}`)
      expect(response?.status()).toBe(200)
      await expect(page.locator("h1")).toHaveText(category.name)
      await expect(page.locator(".tool-card:not(.is-empty)")).toHaveCount(count)
      const text = await page.locator("body").innerText()
      expect(text).not.toContain("coming soon")
      expect(text).not.toContain("not implemented")
    })
  }
})

for (const entry of toolIndex) {
  test(`${entry.category} / ${entry.slug} renders the full contract`, async ({ page }) => {
    const response = await page.goto(`/tools/${entry.slug}`)
    expect(response?.status()).toBe(200)
    await expect(page.locator("h1")).toHaveText(entry.name)

    if (entry.kind === "compute") {
      // Phase 4.3 replaced the frozen workbench for compute tools.
      await expect(page.locator("[data-compute-host]")).toBeVisible()
      await expect(page.locator("[data-compute-result], [data-compute-skeleton]")).toHaveCount(1)
      await expect(page.locator(".tool-workbench")).toHaveCount(0)
    } else if (entry.kind === "job" && entry.impl !== "legacy") {
      // Phase 5.2/5.3 replaced the frozen workbench for ported jobs.
      await expect(page.getByTestId("job-empty")).toBeVisible()
      await expect(page.getByTestId("job-choose-files")).toBeVisible()
      await expect(page.locator(".tool-workbench")).toHaveCount(0)
    } else if (entry.kind === "workspace" && entry.impl !== "legacy") {
      // Phase 7.1 replaced the frozen workbench for ported workspaces.
      await expect(page.locator(`[data-workspace-host="${entry.slug}"]`)).toBeVisible()
      if ((entry.accepts ?? []).length === 0) {
        // A no-input workspace mounts its editor directly; there is no dropzone.
        await expect(page.getByTestId("workspace-empty")).toHaveCount(0)
        await expect(page.getByTestId("workspace-choose-files")).toHaveCount(0)
      } else {
        await expect(page.getByTestId("workspace-empty")).toBeVisible()
        await expect(page.getByTestId("workspace-choose-files")).toBeVisible()
      }
      await expect(page.locator(".tool-workbench")).toHaveCount(0)
    } else {
      await expect(page.locator(".tool-workbench")).toBeVisible()
      await expect(page.getByTestId("run-tool")).toBeVisible()

      const manifest = legacyBySlug.get(entry.slug)
      if (manifest !== undefined) {
        await expect(page.locator(".example-block")).toContainText(manifest.example)
        await expect(page.getByTestId("use-example")).toBeVisible()
        await expect(page.locator(".faq-item summary")).toHaveText(manifest.faq.question)
        await expect(page.locator(".faq-item p")).toHaveText(manifest.faq.answer)
      }
    }

    const statusLine = page.getByTestId("status-line")
    await expect(statusLine).toContainText("Runs in this browser · nothing uploaded")
    await expect(statusLine.locator('a[href="/privacy"]')).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `https://liteutils.site/tools/${entry.slug}`,
    )
    const body = await page.locator("body").innerText()
    expect(body).not.toContain("coming soon")
    expect(body).not.toContain("not implemented")
  })
}

test("legacy category URLs are 301 redirects from the generated file", () => {
  const lines = readFileSync(path.resolve("apps/web/public/_redirects"), "utf8").trim().split("\n")
  const redirects = new Map(
    lines.map((line) => {
      const [from, to, status] = line.split(" ")
      expect(status).toBe("301")
      return [from, to] as const
    }),
  )

  for (const category of CATEGORIES) {
    for (const drawer of category.legacyIds) {
      if (drawer === category.id) {
        expect(redirects.has(`/category/${drawer}`)).toBe(false)
      } else {
        expect(redirects.get(`/category/${drawer}`)).toBe(`/category/${category.id}`)
      }
    }
    expect(redirects.has(`/category/${category.id}`)).toBe(false)
  }
  expect(redirects.get("/category/image")).toBe("/category/images")
  expect(redirects.get("/category/video")).toBe("/category/media")
  expect(redirects.get("/category/audio")).toBe("/category/media")
  expect(redirects.get("/category/student")).toBe("/category/text")
  expect(redirects.get("/category/crypto")).toBe("/category/security")
})

test("every built-in recipe has a public page with its own copy", async ({ page }) => {
  for (const recipe of recipeIndex) {
    await test.step(recipe.slug, async () => {
      const response = await page.goto(`/recipes/${recipe.slug}`)
      expect(response?.status()).toBe(200)
      await expect(page.locator("h1")).toHaveText(recipe.name)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        `https://liteutils.site/recipes/${recipe.slug}`,
      )
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        "content",
        recipe.description,
      )
      await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
      await expect(page.locator("h2", { hasText: "How to use it" })).toBeVisible()
      await expect(page.getByTestId("recipe-faq")).toBeVisible()
    })
  }
})

test("404 and workspace routes render in the stationery language", async ({ page }) => {
  await page.goto("/404")
  await expect(page.locator(".not-found h1")).toContainText("not in the catalog")

  for (const [route, heading] of [
    ["/desk", "Files that stay put"],
    ["/stacks", "Stacks"],
    ["/recipes", "Recipes"],
  ] as const) {
    const response = await page.goto(route)
    expect(response?.status()).toBe(200)
    await expect(page.locator("h1")).toContainText(heading)
  }
})
