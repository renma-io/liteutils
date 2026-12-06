import { expect, test } from "@playwright/test"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

test.use({ serviceWorkers: "block" })

test("the development block gallery is absent from the production export", async ({ page }) => {
  // The preview host answers 404 (Chromium may report it as a navigation
  // failure), and either way no app content is served for the dev route.
  const response = await page.goto("/dev/blocks").catch(() => null)
  if (response !== null) expect(response.status()).toBe(404)
  await expect(page.locator("[data-result-blocks]")).toHaveCount(0)
  await expect(page.locator(".not-found")).toHaveCount(0)

  const dist = path.resolve("apps/web/dist")
  expect(existsSync(path.join(dist, "dev", "blocks", "index.html"))).toBe(false)
  expect(existsSync(path.join(dist, "dev", "blocks.html"))).toBe(false)
  const sitemap = readFileSync(path.join(dist, "sitemap.xml"), "utf8")
  expect(sitemap).not.toContain("/dev/blocks")
})
