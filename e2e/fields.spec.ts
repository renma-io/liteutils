import { expect, test } from "@playwright/test"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

test.use({ serviceWorkers: "block" })

test("the development field gallery is absent from the production export", async ({ page }) => {
  const response = await page.goto("/dev/fields").catch(() => null)
  if (response !== null) expect(response.status()).toBe(404)
  await expect(page.locator("[data-field-gallery]")).toHaveCount(0)
  await expect(page.locator(".not-found")).toHaveCount(0)

  const dist = path.resolve("apps/web/dist")
  expect(existsSync(path.join(dist, "dev", "fields", "index.html"))).toBe(false)
  expect(existsSync(path.join(dist, "dev", "fields.html"))).toBe(false)
  const sitemap = readFileSync(path.join(dist, "sitemap.xml"), "utf8")
  expect(sitemap).not.toContain("/dev/fields")
})
