import { expect, test } from "@playwright/test"

const dispatchUpdateAvailable = (page: import("@playwright/test").Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("liteutils:update-available")))

const dispatchBeforeInstallPrompt = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const event = new Event("beforeinstallprompt")
    Object.defineProperty(event, "prompt", {
      configurable: true,
      value: () => Promise.resolve(),
    })
    Object.defineProperty(event, "userChoice", {
      configurable: true,
      value: Promise.resolve({ outcome: "accepted", platform: "web" }),
    })
    window.dispatchEvent(event)
  })

test("PWA update prompt appears and can be dismissed", async ({ page }) => {
  await page.goto("/")
  const update = page.locator("[data-update-app]")

  // The lifecycle actor is created during hydration. Retrying the synthetic
  // event keeps this test independent of the real service worker.
  await expect
    .poll(async () => {
      await dispatchUpdateAvailable(page)
      return update.count()
    })
    .toBe(1)

  await expect(update).toBeVisible()
  await expect(update).toContainText("Update available")
  await expect(update).toHaveAccessibleName(/update available/i)
  await expect(update).toHaveAttribute("type", "button")

  await page.locator("[data-dismiss-update]").click()
  await expect(update).toHaveCount(0)
})

test("PWA install prompt appears and hides after it is used", async ({ page }) => {
  await page.goto("/")
  const install = page.locator("[data-install-app]")

  await expect
    .poll(async () => {
      await dispatchBeforeInstallPrompt(page)
      return install.count()
    })
    .toBe(1)

  await expect(install).toBeVisible()
  await expect(install).toContainText("Install app")
  await expect(install).toHaveAccessibleName(/install app/i)
  await expect(install).toHaveAttribute("type", "button")

  await install.click()
  await expect(install).toHaveCount(0)
})

test("PWA home stamp explains 0 REQUESTS", async ({ page }) => {
  await page.goto("/")
  const stamp = page.getByTestId("requests-stamp")
  const detail = stamp.locator(".stamp-detail")

  await expect(stamp).toBeVisible()
  await expect(stamp).toContainText("0 REQUESTS")
  await expect(detail).toBeHidden()

  await stamp.locator("summary").click()
  await expect(detail).toBeVisible()
  await expect(detail).toContainText("connect-src 'self'")
  await expect(detail).toContainText("same-origin")
  await expect(detail).toContainText("No uploads")
  await expect(detail).toContainText("no analytics")
  await expect(detail).toContainText("no third-party fonts")

  await page.goto("/tools/json-formatter")
  const statusLine = page.getByTestId("status-line")
  await expect(statusLine).toContainText("Runs in this browser · nothing uploaded")
  await statusLine.getByRole("link", { name: /nothing uploaded/ }).click()
  await expect(page).toHaveURL(/\/privacy\/?$/)
  await expect(
    page.getByRole("heading", { name: "Private by construction, not by promise." }),
  ).toBeVisible()
  await expect(page.locator("pre", { hasText: "connect-src 'self'" })).toBeVisible()
})
