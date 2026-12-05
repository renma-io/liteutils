import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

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

const catalog: Catalog = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/catalog.json"), "utf8"),
)

test("home presents the desk and all twelve drawers", async ({ page }) => {
  const response = await page.goto("/")
  expect(response?.status()).toBe(200)
  await expect(page.locator("h1")).toContainText("Put it on the desk")
  await expect(page.locator(".drawer-card")).toHaveCount(12)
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

  await expect(page).toHaveURL(/\/category\/paperwork\/?$/)
  await expect(page.locator("h1")).toHaveText("Paperwork")
  await expect(page).toHaveTitle(/Paperwork tools/)

  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator("h1")).toContainText("Put it on the desk")
})

test("every drawer page lists exactly twelve working tools", async ({ page }) => {
  for (const category of catalog.categories) {
    await test.step(category.name, async () => {
      const response = await page.goto(`/category/${category.id}`)
      expect(response?.status()).toBe(200)
      await expect(page.locator("h1")).toHaveText(category.name)
      await expect(page.locator(".tool-card:not(.is-empty)")).toHaveCount(12)
      const text = await page.locator("body").innerText()
      expect(text).not.toContain("coming soon")
      expect(text).not.toContain("not implemented")
    })
  }
})

for (const tool of catalog.tools) {
  test(`${tool.primaryCategory} / ${tool.slug} renders the full contract`, async ({ page }) => {
    const response = await page.goto(`/tools/${tool.slug}`)
    expect(response?.status()).toBe(200)
    await expect(page.locator("h1")).toHaveText(tool.name)
    await expect(page.locator(".tool-workbench")).toBeVisible()
    await expect(page.getByTestId("run-tool")).toBeVisible()
    await expect(page.locator(".example-block")).toContainText(tool.example)
    await expect(page.getByTestId("use-example")).toBeVisible()
    await expect(page.locator(".faq-item summary")).toHaveText(tool.faq.question)
    await expect(page.locator(".faq-item p")).toHaveText(tool.faq.answer)
    await expect(page.locator(".tool-stamp").first()).toContainText("LOCAL")
    await expect(page.locator(".tool-stamp").first()).toContainText("0 REQUESTS")
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `https://liteutils.site/tools/${tool.slug}`,
    )
    const body = await page.locator("body").innerText()
    expect(body).not.toContain("coming soon")
    expect(body).not.toContain("not implemented")
  })
}

test("404 and workspace routes render in the stationery language", async ({ page }) => {
  await page.goto("/404")
  await expect(page.locator(".not-found h1")).toContainText("not in the catalog")

  for (const [route, heading] of [
    ["/desk", "Files that stay put"],
    ["/stacks", "Many files. One quiet queue"],
    ["/recipes", "Chain a few tools"],
  ] as const) {
    const response = await page.goto(route)
    expect(response?.status()).toBe(200)
    await expect(page.locator("h1")).toContainText(heading)
  }
})
