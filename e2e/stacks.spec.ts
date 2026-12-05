import { expect, test } from "@playwright/test"

const svg = (color: string, width = 160, height = 100) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${color}"/></svg>`,
  )

const zipText = async (download: import("@playwright/test").Download): Promise<string> => {
  const stream = await download.createReadStream()
  if (stream === null) throw new Error("The ZIP download did not expose a stream.")
  const chunks: Array<Buffer> = []
  for await (const chunk of stream) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString("latin1")
}

test("a stack runs two images one at a time and downloads one ZIP", async ({ page }) => {
  await page.goto("/stacks")
  await expect(page.getByTestId("cancel-stack")).toBeDisabled()

  await page.getByTestId("stack-file-input").setInputFiles([
    { name: "stack-one.svg", mimeType: "image/svg+xml", buffer: svg("#E4572E") },
    { name: "stack-two.svg", mimeType: "image/svg+xml", buffer: svg("#2A9D8F") },
  ])
  await expect(page.locator(".stack-summary")).toContainText("2 files")
  await expect(page.getByTestId("stack-estimate")).toContainText("2 expected outputs")
  await expect(page.getByTestId("stack-estimate")).toContainText("2 total")

  await page.getByTestId("run-stack").click()
  await expect(page.getByTestId("stack-zip")).toBeVisible({ timeout: 60_000 })
  await expect(page.locator(".stack-status.status-done")).toHaveCount(2)
  await expect(page.locator(".stack-status.status-queued")).toHaveCount(0)
  await expect(page.locator(".stack-status.status-running")).toHaveCount(0)
  await expect(page.getByTestId("stack-notice")).toContainText("2/2 finished")

  const download = page.waitForEvent("download")
  await page.getByTestId("stack-zip").click()
  const zip = await download
  expect(zip.suggestedFilename()).toMatch(/stack\.zip$/)
  const archive = await zipText(zip)
  expect(archive).toContain("stack-one")
  expect(archive).toContain("stack-two")
})

test("a stack saves the selected tool as a recipe that survives a reload", async ({ page }) => {
  const name = "Stack recipe E2E"
  await page.goto("/stacks")

  await page.getByTestId("save-stack-recipe").click()
  await expect(page.locator(".tool-error")).toContainText("Add at least one file")

  await page.getByTestId("stack-file-input").setInputFiles({
    name: "recipe-source.svg",
    mimeType: "image/svg+xml",
    buffer: svg("#264653"),
  })
  await page.getByTestId("save-stack-recipe").click()
  await expect(page.locator(".tool-error")).toContainText("name")

  await page.getByTestId("stack-recipe-name").fill(name)
  await page.getByTestId("save-stack-recipe").click()
  await expect(page.getByTestId("stack-recipe-notice")).toContainText(name)
  await expect(page.getByTestId("stack-recipe-notice")).toContainText("Saved")
  await expect(page.getByTestId("stack-recipe-link")).toBeVisible()

  await page.getByTestId("stack-recipe-link").click()
  await expect(page).toHaveURL(/\/recipes$/)
  await page.reload()
  await expect(page.locator(".recipe-link", { hasText: name })).toBeVisible()
})

test("a saved recipe runs every step on every stacked file", async ({ page }) => {
  await page.goto("/stacks")
  await page.getByTestId("stack-file-input").setInputFiles([
    { name: "recipe-one.svg", mimeType: "image/svg+xml", buffer: svg("#E4572E", 200, 120) },
    { name: "recipe-two.svg", mimeType: "image/svg+xml", buffer: svg("#2A9D8F", 200, 120) },
  ])
  await page
    .getByTestId("stack-recipe-select")
    .selectOption({ label: "Publish-ready screenshot (3 steps)" })
  await expect(page.locator(".stack-recipe-steps li")).toHaveCount(3)
  await expect(page.locator(".stack-recipe-steps")).toContainText("Snapshot Resize")
  await expect(page.locator(".stack-recipe-steps")).toContainText("Snapshot Squeeze")

  await page.getByTestId("run-stack").click()
  await expect(page.getByTestId("stack-zip")).toBeVisible({ timeout: 60_000 })
  await expect(page.locator(".stack-status.status-done")).toHaveCount(2)

  const download = page.waitForEvent("download")
  await page.getByTestId("stack-zip").click()
  const archive = await zipText(await download)
  expect(archive).toContain("recipe-one")
  expect(archive).toContain("recipe-two")
  expect(archive).toContain(".webp")
})

test("a stack recipe output step names its per-file text file", async ({ page }) => {
  const name = "Stack output E2E"
  await page.goto("/recipes")
  await page.getByRole("button", { name: "New" }).click()
  await page.getByTestId("recipe-name").fill(name)
  await page.getByLabel("Step 1 tool").selectOption("word-count")
  await page.getByTestId("add-transform-step").click()
  await page.getByTestId("recipe-transform-operation-1").selectOption("uppercase")
  await page.getByTestId("add-output-step").click()
  await page.getByTestId("recipe-output-name-2").fill("stack-counts.txt")
  await page.getByTestId("save-recipe").click()
  await expect(page.locator(".recipe-link", { hasText: name })).toBeVisible()

  await page.goto("/stacks")
  await page.getByTestId("stack-recipe-select").selectOption({ label: `${name} (3 steps)` })
  await expect(page.locator(".stack-recipe-steps")).toContainText("Transform · Uppercase")
  await page.getByTestId("stack-file-input").setInputFiles([
    { name: "first.txt", mimeType: "text/plain", buffer: Buffer.from("first file") },
    { name: "second.txt", mimeType: "text/plain", buffer: Buffer.from("second file") },
  ])
  await page.getByLabel("Shared text").fill("Two files, one recipe")

  await page.getByTestId("run-stack").click()
  await expect(page.getByTestId("stack-zip")).toBeVisible({ timeout: 60_000 })
  const done = page.locator(".stack-status.status-done")
  await expect(done).toHaveCount(2)
  await expect(done.first()).toContainText("stack-counts.txt")
  await expect(done.nth(1)).toContainText("stack-counts.txt")

  const download = page.waitForEvent("download")
  await page.getByTestId("stack-zip").click()
  const archive = await zipText(await download)
  expect(archive).toContain("stack-counts.txt")
  expect(archive).toContain("stack/01-first/")
  expect(archive).toContain("stack/02-second/")
})

test("a corrupt file fails alone, retries, and clears without losing the good output", async ({
  page,
}) => {
  await page.goto("/stacks")
  await page.getByTestId("stack-file-input").setInputFiles([
    { name: "good-image.svg", mimeType: "image/svg+xml", buffer: svg("#2A9D8F") },
    {
      name: "broken-image.png",
      mimeType: "image/png",
      buffer: Buffer.from("this is not really a PNG, just a text file pretending"),
    },
  ])
  await expect(page.locator(".stack-summary")).toContainText("2 files")

  await page.getByTestId("run-stack").click()
  await expect(page.getByTestId("stack-zip")).toBeVisible({ timeout: 60_000 })
  await expect(page.locator(".stack-status.status-done")).toHaveCount(1)
  await expect(page.locator(".stack-status.status-done")).toContainText("good-image.svg")
  const failedRow = page.locator(".stack-status.status-failed")
  await expect(failedRow).toHaveCount(1)
  await expect(failedRow).toContainText("broken-image.png")
  await expect(failedRow).not.toContainText("file-2")

  const download = page.waitForEvent("download")
  await page.getByTestId("stack-zip").click()
  const archive = await zipText(await download)
  expect(archive).toContain("good-image")
  expect(archive).not.toContain("broken-image")

  const retry = page.getByTestId("retry-failed")
  await expect(retry).toBeVisible()
  await expect(retry).toBeEnabled()
  await retry.click()
  await expect(page.getByTestId("stack-notice")).toContainText("Retried the failed files", {
    timeout: 60_000,
  })
  await expect(page.getByTestId("stack-zip")).toBeVisible()
  await expect(page.locator(".stack-status.status-done")).toHaveCount(1)
  await expect(failedRow).toContainText("broken-image.png")

  await failedRow.getByRole("button", { name: "Remove" }).click()
  await expect(page.locator(".stack-status.status-failed")).toHaveCount(0)
  await expect(page.locator(".stack-status.status-done")).toHaveCount(1)
  await expect(page.getByTestId("stack-zip")).toBeVisible()

  await expect(page.getByTestId("clear-completed")).toBeVisible()
  await page.getByTestId("clear-completed").click()
  await expect(page.locator(".stack-status")).toHaveCount(0)
  await expect(page.getByTestId("stack-zip")).toBeHidden()
  await expect(page.getByTestId("stack-notice")).toContainText("Cleared")
})

test("cancel is only armed during a run and skips the rest of the queue", async ({ page }) => {
  await page.goto("/stacks")
  const files = Array.from({ length: 12 }, (_, index) => ({
    name: `cancel-${index + 1}.svg`,
    mimeType: "image/svg+xml",
    buffer: svg(index % 2 === 0 ? "#E4572E" : "#264653"),
  }))
  await page.getByTestId("stack-file-input").setInputFiles(files)
  await expect(page.locator(".stack-summary")).toContainText("12 files")

  const cancel = page.getByTestId("cancel-stack")
  await expect(cancel).toBeDisabled()
  await page.getByTestId("run-stack").click()
  await expect(cancel).toBeEnabled()
  await cancel.click()
  await expect(cancel).toBeDisabled()
  await expect(page.locator(".stack-status.status-running")).toHaveCount(0)
  await expect(page.locator(".stack-status.status-skipped").first()).toBeVisible()
  await expect(page.getByTestId("stack-notice")).toContainText("Cancelled")
})
