import { expect, test } from "@playwright/test"

test.use({ serviceWorkers: "block" })

test("a starred tool stays in the sidebar and on /favorites after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/json-formatter")

  const star = page.getByRole("button", { name: "Favorite JSON Formatter" })
  await expect(star).toHaveAttribute("aria-pressed", "false")
  await star.click()
  await expect(star).toHaveAttribute("aria-pressed", "true")

  const sidebar = page.getByTestId("sidebar")
  const sidebarFavorite = sidebar
    .getByTestId("sidebar-favorites")
    .locator('[data-sidebar-favorite="json-formatter"]')
  await expect(sidebarFavorite).toHaveAttribute("href", "/tools/json-formatter")

  await page.reload()
  await expect(page.getByRole("button", { name: "Favorite JSON Formatter" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await expect(sidebarFavorite).toBeVisible()

  await sidebar.getByRole("link", { name: "Favorites", exact: true }).click()
  await expect(page).toHaveURL(/\/favorites\/?$/)
  await expect(page.getByRole("heading", { name: "Favorites", exact: true })).toBeVisible()
  await expect(
    page.getByTestId("favorites-list").locator('a[href="/tools/json-formatter"]'),
  ).toBeVisible()

  await page.getByRole("button", { name: "Remove JSON Formatter from favorites" }).click()
  await expect(page.getByTestId("favorites-empty")).toBeVisible()
  await expect(sidebarFavorite).toHaveCount(0)
})

test("a recent tool survives a reload and appears on /recent", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/word-count")

  const sidebar = page.getByTestId("sidebar")
  const sidebarRecent = sidebar
    .getByTestId("sidebar-recent")
    .locator('[data-sidebar-recent="word-count"]')
  await expect(sidebarRecent).toBeVisible()

  await page.goto("/recent")
  await expect(page.getByRole("heading", { name: "Recent", exact: true })).toBeVisible()
  await expect(
    page.getByTestId("recent-tools").locator('[data-recent-tool="word-count"]'),
  ).toBeVisible()

  await page.reload()
  await expect(
    page.getByTestId("recent-tools").locator('[data-recent-tool="word-count"]'),
  ).toBeVisible()
})

test("the empty personal lists explain how they fill up", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })

  await page.goto("/favorites")
  await expect(page.getByTestId("favorites-empty")).toContainText("No favorites yet")
  await expect(page.getByTestId("favorites-empty")).toContainText("press the star")

  await page.goto("/recent")
  await expect(page.getByTestId("recent-empty")).toContainText("Nothing recent yet")
  await expect(page.getByTestId("recent-empty")).toContainText("Open a tool page")
})
