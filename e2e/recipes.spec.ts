import { expect, test } from "@playwright/test"

const svg = (color: string, width = 120, height = 80) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${color}"/></svg>`,
  )

test("a step option changes the recipe result", async ({ page }) => {
  await page.goto("/recipes")
  await page.getByRole("button", { name: /Clean dataset/ }).click()

  const indent = page.getByTestId("step-2-option-indent")
  await expect(indent).toBeVisible()
  await indent.selectOption("4")
  await expect(indent).toHaveValue("4")

  await page.getByTestId("recipe-input").fill("name,age\nAda,36\nGrace,37")
  await page.getByTestId("run-recipe").click()

  await expect(page.locator(".recipe-log .log-done")).toHaveCount(3, { timeout: 60_000 })
  const result = await page.getByTestId("recipe-result").textContent()
  expect(result).toContain('\n    {\n        "name": "Ada"')
})

test("duplicating a recipe keeps both after save and reload", async ({ page }) => {
  await page.goto("/recipes")
  await page.getByRole("button", { name: /Title workshop/ }).click()

  await page.getByTestId("duplicate-recipe").click()
  await expect(page.getByTestId("recipe-name")).toHaveValue("Copy of Title workshop")
  await expect(page.locator(".recipe-link", { hasText: "Copy of Title workshop" })).toBeVisible()

  await page.getByTestId("recipe-name").fill("Workshop copy")
  await page.getByTestId("save-recipe").click()
  await expect(page.locator(".recipe-link", { hasText: "Workshop copy" })).toBeVisible()

  await page.reload()
  await expect(page.locator(".recipe-link", { hasText: "Workshop copy" })).toBeVisible()
  await expect(page.locator(".recipe-link", { hasText: "Title workshop" })).toBeVisible()
})

test("sharing warns first, then a compressed fragment restores the recipe", async ({ page }) => {
  await page.goto("/recipes")
  await page.getByRole("button", { name: /Title workshop/ }).click()

  await page.getByTestId("share-recipe").click()
  const warning = page.getByTestId("share-warning")
  await expect(warning).toBeVisible()
  await expect(warning).toContainText("tool names and options")
  await expect(warning).toContainText("never file bytes or local paths")
  await expect(page.getByTestId("share-url")).toHaveCount(0)

  await page.getByTestId("confirm-share").click()
  const link = await page.getByTestId("share-url").inputValue()
  expect(link).toContain("#recipe=gz.")
  expect(link).not.toContain("data:")

  await page.goto(link)
  await expect(page.getByTestId("recipe-name")).toHaveValue("Title workshop")
})

test("an output step saves the chain text under a chosen name", async ({ page }) => {
  await page.goto("/recipes")
  await page.getByRole("button", { name: "New" }).click()

  await page.getByLabel("Step 1 tool").selectOption("word-count")
  await page.getByTestId("recipe-input").fill("Hello local world. Another sentence.")

  await page.getByTestId("add-output-step").click()
  await expect(page.getByTestId("recipe-step-kind-1")).toHaveValue("output")
  await page.getByTestId("recipe-output-name-1").fill("counts.txt")

  await page.getByTestId("run-recipe").click()
  await expect(page.locator(".recipe-log .log-done")).toHaveCount(2, { timeout: 60_000 })

  const output = page.getByTestId("recipe-output")
  await expect(output).toHaveCount(1)
  await expect(output).toHaveAttribute("download", "counts.txt")

  const download = page.waitForEvent("download")
  await output.click()
  const saved = await download
  expect(saved.suggestedFilename()).toBe("counts.txt")

  await page.getByTestId("recipe-name").fill("Counts recipe")
  await page.getByTestId("save-recipe").click()
  await page.reload()
  await page.getByRole("button", { name: /Counts recipe/ }).click()
  await expect(page.getByTestId("recipe-step-kind-1")).toHaveValue("output")
  await expect(page.getByTestId("recipe-output-name-1")).toHaveValue("counts.txt")
})

test("the Publish-ready screenshot starter runs a staged SVG", async ({ page }) => {
  await page.goto("/recipes")
  await page.getByRole("button", { name: /Publish-ready screenshot/ }).click()

  await page.getByTestId("recipe-file-input").setInputFiles({
    name: "publish-shot.svg",
    mimeType: "image/svg+xml",
    buffer: svg("#E4572E"),
  })
  await expect(page.locator(".staged-list")).toContainText("publish-shot.svg")

  await page.getByTestId("run-recipe").click()
  await expect(page.locator(".recipe-log .log-done")).toHaveCount(3, { timeout: 60_000 })

  const output = page.getByTestId("recipe-output").first()
  await expect(output).toBeVisible()
  expect(await output.getAttribute("download")).toMatch(/\.(webp|png|jpe?g)$/)

  const download = page.waitForEvent("download")
  await output.click()
  const saved = await download
  expect(saved.suggestedFilename()).toMatch(/\.(webp|png|jpe?g)$/)
})
