import { expect, test } from "@playwright/test"

const png = (color: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="${color}"/></svg>`,
  )

test("the Desk keeps a file across a reload and clears locally", async ({ page }) => {
  await page.goto("/desk")
  await page.getByTestId("desk-file-input").setInputFiles({
    name: "paperwork.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Nothing leaves this tab.\n"),
  })
  await expect(page.locator(".desk-card")).toContainText("paperwork.txt")

  await page.reload()
  await expect(page.locator(".desk-card")).toContainText("paperwork.txt")
  await expect(page.locator(".desk-card")).toContainText("text/plain")

  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("paperwork.txt")

  await page.getByRole("button", { name: "Clear the Desk" }).click()
  await page.getByRole("button", { name: "Yes, clear the Desk" }).click()
  await expect(page.locator(".empty-state")).toContainText("Nothing on the desk yet")
  await page.reload()
  await expect(page.locator(".desk-card")).toHaveCount(0)
})

test("a Desk file stages into a tool and the output comes back", async ({ page }) => {
  await page.goto("/desk")
  await page.getByTestId("desk-file-input").setInputFiles({
    name: "shelf-paper.svg",
    mimeType: "image/svg+xml",
    buffer: png("#264653"),
  })
  await expect(page.locator(".desk-card")).toContainText("shelf-paper.svg")

  await page.goto("/tools/image-compress")
  const shelfItem = page.locator(".desk-shelf-list li", { hasText: "shelf-paper.svg" })
  await expect(shelfItem).toBeVisible()
  await shelfItem.getByRole("button", { name: "Stage" }).click()
  await expect(page.locator(".staged-list")).toContainText("shelf-paper.svg")
  await expect(page.getByTestId("desk-notice")).toContainText("Staged")

  await page.getByTestId("run-tool").click()
  await expect(page.getByTestId("save-to-desk")).toBeVisible({ timeout: 60_000 })
  await page.getByTestId("save-to-desk").click()
  await expect(page.getByTestId("desk-notice")).toContainText("Saved 1 file to the Desk")

  await page.goto("/desk")
  await expect(page.locator(".desk-card")).toHaveCount(2)
  await expect(page.locator(".desk-list")).toContainText("shelf-paper-compressed")
})

test("a stack processes two images and downloads one ZIP", async ({ page }) => {
  await page.goto("/stacks")
  await page.getByTestId("stack-file-input").setInputFiles([
    { name: "one.svg", mimeType: "image/svg+xml", buffer: png("#E4572E") },
    { name: "two.svg", mimeType: "image/svg+xml", buffer: png("#2A9D8F") },
  ])
  await expect(page.locator(".stack-summary")).toContainText("2 files")
  await page.getByTestId("run-stack").click()
  await expect(page.getByTestId("stack-zip")).toBeVisible({ timeout: 60_000 })
  const download = page.waitForEvent("download")
  await page.getByTestId("stack-zip").click()
  expect((await download).suggestedFilename()).toMatch(/stack\.zip$/)
  await expect(page.locator(".stack-status.status-done")).toHaveCount(2)
})

test("a three-step recipe runs, saves, and survives a reload", async ({ page }) => {
  await page.goto("/recipes")
  await page.getByRole("button", { name: /Title workshop/ }).click()
  await page.getByTestId("recipe-input").fill("hello local world")
  await page.getByTestId("run-recipe").click()
  await expect(page.locator(".recipe-log .log-done")).toHaveCount(3)
  await expect(page.getByTestId("recipe-result")).toContainText("Words: 1")
  await expect(page.getByTestId("recipe-result")).toContainText("Characters (with spaces): 17")

  await page.getByRole("button", { name: "New" }).click()
  await page.getByTestId("recipe-name").fill("My test chain")
  await page.getByTestId("recipe-input").fill("  Ada   Lovelace  ")
  await page.getByTestId("save-recipe").click()
  await page.reload()
  await expect(page.locator(".recipe-link", { hasText: "My test chain" })).toBeVisible()
})

test("the page enforces a local-only network policy", async ({ page }) => {
  await page.goto("/tools/json-formatter")
  const result = await page.evaluate(async () => {
    try {
      await fetch("https://example.com/liteutils-probe", { mode: "no-cors" })
      return "allowed"
    } catch (error) {
      return error instanceof Error ? error.name : "blocked"
    }
  })
  expect(result).not.toBe("allowed")

  const external = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((name) => !name.startsWith(window.location.origin) && !name.startsWith("blob:")),
  )
  expect(external).toEqual([])
})

test("a saved recipe runs offline", async ({ page, context }) => {
  await page.goto("/recipes")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await page.evaluate(async () => {
    if (navigator.serviceWorker.controller === null) {
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    return navigator.serviceWorker.controller !== null
  })

  await context.setOffline(true)
  try {
    await page.reload()
    await page.getByRole("button", { name: /Title workshop/ }).click()
    await page.getByTestId("recipe-input").fill("Offline recipe still works")
    await page.getByTestId("run-recipe").click()
    await expect(page.locator(".recipe-log .log-done")).toHaveCount(3, { timeout: 60_000 })
    await expect(page.getByTestId("recipe-result")).toContainText("Words:")
  } finally {
    await context.setOffline(false)
  }
})

test("the installed shell runs a tool offline", async ({ page, context }) => {
  await page.goto("/tools/word-count")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await page.evaluate(async () => {
    if (navigator.serviceWorker.controller === null) {
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    return navigator.serviceWorker.controller !== null
  })

  await context.setOffline(true)
  try {
    await page.reload()
    await expect(page.locator("h1")).toBeVisible()
    await page.getByTestId("use-example").click()
    await page.getByTestId("run-tool").click()
    await expect(page.getByTestId("tool-result")).toContainText("a", { timeout: 30_000 })
  } finally {
    await context.setOffline(false)
  }
})
