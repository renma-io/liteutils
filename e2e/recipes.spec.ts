import { expect, test } from "@playwright/test"

const svg = (color: string, width = 120, height = 80) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${color}"/></svg>`,
  )

const downloadText = async (download: import("@playwright/test").Download): Promise<string> => {
  const stream = await download.createReadStream()
  if (stream === null) throw new Error("The download did not expose a stream.")
  const chunks: Array<Buffer> = []
  for await (const chunk of stream) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString("utf8")
}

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

test("transform steps run, save, and survive a share link", async ({ page }) => {
  await page.goto("/recipes")
  await page.getByRole("button", { name: "New" }).click()
  await page.getByRole("button", { name: "Remove" }).first().click()

  await page.getByTestId("add-transform-step").click()
  await page.getByTestId("recipe-transform-operation-0").selectOption("replace")
  await page.getByTestId("recipe-transform-find-0").fill("cat")
  await page.getByTestId("recipe-transform-replace-0").fill("dog")

  await page.getByTestId("add-transform-step").click()
  await page.getByTestId("recipe-transform-operation-1").selectOption("uppercase")

  await page.getByTestId("add-output-step").click()
  await page.getByTestId("recipe-output-name-2").fill("story.txt")
  await page.getByTestId("recipe-input").fill("The cat sat.")

  await page.getByTestId("run-recipe").click()
  await expect(page.locator(".recipe-log .log-done")).toHaveCount(3, { timeout: 60_000 })
  await expect(page.getByTestId("recipe-result")).toHaveText("THE DOG SAT.")
  await expect(page.locator(".recipe-log")).toContainText("Transform · Find and replace")
  await expect(page.locator(".recipe-log")).toContainText("Transform · Uppercase")

  const download = page.waitForEvent("download")
  await page.getByTestId("recipe-output").click()
  expect(await downloadText(await download)).toBe("THE DOG SAT.")

  await page.getByTestId("recipe-name").fill("Transform story")
  await page.getByTestId("save-recipe").click()
  await page.reload()
  await page.getByRole("button", { name: /Transform story/ }).click()
  await expect(page.getByTestId("recipe-step-kind-0")).toHaveValue("transform")
  await expect(page.getByTestId("recipe-transform-operation-0")).toHaveValue("replace")
  await expect(page.getByTestId("recipe-transform-find-0")).toHaveValue("cat")
  await expect(page.getByTestId("recipe-step-kind-1")).toHaveValue("transform")
  await expect(page.getByTestId("recipe-transform-operation-1")).toHaveValue("uppercase")

  await page.getByTestId("share-recipe").click()
  await page.getByTestId("confirm-share").click()
  const link = await page.getByTestId("share-url").inputValue()
  await page.goto(link)
  await expect(page.getByTestId("recipe-name")).toHaveValue("Transform story")
  await expect(page.getByTestId("recipe-step-kind-0")).toHaveValue("transform")
  await expect(page.getByTestId("recipe-transform-operation-0")).toHaveValue("replace")
  await expect(page.getByTestId("recipe-transform-find-0")).toHaveValue("cat")
  await expect(page.getByTestId("recipe-step-kind-2")).toHaveValue("output")
})

test("Then → JSON to CSV starts a chain and saves it as a recipe", async ({ page }) => {
  const input = '{"name":"Ada","age":36}'
  const formatted = '{\n  "name": "Ada",\n  "age": 36\n}'

  await page.goto("/tools/json-formatter")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  await page.getByRole("textbox", { name: "JSON" }).fill(input)

  await page
    .getByTestId("chain-bar")
    .getByRole("button", { name: "JSON to CSV", exact: true })
    .click()

  await expect(page).toHaveURL(/\/tools\/json-to-csv\/?$/)
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const breadcrumb = page.getByTestId("chain-breadcrumb")
  await expect(breadcrumb).toContainText("JSON Formatter")
  await expect(breadcrumb).toContainText("JSON to CSV")
  await expect(page.getByRole("textbox", { name: "JSON" })).toHaveValue(formatted)

  await page.getByTestId("chain-save-recipe").click()
  await expect(page.getByText(/Saved “JSON Formatter → JSON to CSV” to Recipes\./)).toBeVisible()

  await page.goto("/recipes")
  await page.getByRole("button", { name: /JSON Formatter → JSON to CSV/ }).click()
  await page.getByTestId("recipe-input").fill(input)
  await page.getByTestId("run-recipe").click()

  await expect(page.locator(".recipe-log .log-done")).toHaveCount(2, { timeout: 60_000 })
  const result = await page.getByTestId("recipe-result").textContent()
  expect(result).toContain("name,age")
  expect(result).toContain("Ada,36")
})

test("a chain survives reload but not a new tab", async ({ page, context }) => {
  await page.goto("/tools/json-formatter")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  await page.getByRole("textbox", { name: "JSON" }).fill('{"name":"Ada"}')
  await page
    .getByTestId("chain-bar")
    .getByRole("button", { name: "JSON to CSV", exact: true })
    .click()
  await expect(page.getByTestId("chain-breadcrumb")).toContainText("JSON to CSV")

  await page.reload()
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  await expect(page.getByTestId("chain-breadcrumb")).toContainText("JSON Formatter")
  await expect(page.getByRole("textbox", { name: "JSON" })).toHaveValue('{\n  "name": "Ada"\n}')

  const other = await context.newPage()
  await other.goto("/tools/json-to-csv")
  await expect(other.locator('[data-compute-ready="true"]')).toHaveCount(1)
  await expect(other.getByTestId("chain-breadcrumb")).toHaveCount(0)
  await other.close()
})

test("the v2 editor shows an incompatible step and inserts the bridge", async ({ page }) => {
  await page.goto("/recipes/new")
  await expect(page.locator('[data-recipe-editor-ready="true"]')).toBeVisible()

  await page.getByTestId("add-step").click()
  await page.getByTestId("step-palette-search").fill("Image Resizer")
  await page.getByTestId("palette-tool-image-resize").click()
  await expect(page.getByTestId("recipe-step-0")).toContainText("Image Resizer")

  await page
    .getByTestId("recipe-editor-file-input")
    .setInputFiles({ name: "cat.png", mimeType: "image/png", buffer: Buffer.from("png") })

  await page.getByTestId("add-step").click()
  await page.getByTestId("step-palette-search").fill("Merge PDF")
  await page.getByTestId("palette-tool-pdf-merge").click()

  const issue = page.getByTestId("plan-issue")
  await expect(issue).toHaveCount(1)
  await expect(issue).toContainText("Merge PDF")
  await expect(issue).toContainText("Image Resizer")

  await page.getByRole("button", { name: "Insert Images to PDF", exact: true }).click()
  await expect(page.getByTestId("plan-issue")).toHaveCount(0)
  await expect(page.getByTestId("recipe-step-1")).toContainText("Images to PDF")
  await expect(page.getByTestId("recipe-step-2")).toContainText("Merge PDF")
})

test("a v1 recipe opens in the v2 editor and keeps its text output", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "liteutils-recipes-v1",
      JSON.stringify([
        {
          id: "v1-story",
          name: "V1 story",
          createdAt: 1,
          steps: [
            {
              id: "replace",
              kind: "transform",
              toolSlug: "",
              options: { operation: "replace", find: "cat", replace: "dog" },
            },
            {
              id: "uppercase",
              kind: "transform",
              toolSlug: "",
              options: { operation: "uppercase" },
            },
            {
              id: "output",
              kind: "output",
              toolSlug: "",
              options: { filename: "story.txt" },
            },
          ],
        },
      ]),
    )
  })

  await page.goto("/recipes/edit/v1-story")
  await expect(page.locator('[data-recipe-editor-ready="true"]')).toBeVisible()
  await expect(page.getByTestId("recipe-name")).toHaveValue("V1 story")
  await expect(page.getByTestId("recipe-step-0")).toContainText("Find & Replace")
  await expect(page.getByTestId("recipe-step-1")).toContainText("Case Converter")
  await expect(page.locator("[data-plan-issue]")).toHaveCount(0)
  await expect(page.getByTestId("recipe-output-naming")).toHaveValue("story.txt")
  await expect(page.getByTestId("recipe-output-deliver")).toHaveValue("files")

  await page.getByTestId("recipe-editor-input").fill("The cat sat.")
  await expect(page.getByTestId("recipe-editor-output")).toHaveText("THE DOG SAT.")

  await page.getByTestId("run-recipe-editor").click()
  await expect(page.getByTestId("recipe-run-output")).toHaveText("THE DOG SAT.")
})

test("a share link round-trips and leaves text out by default", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "liteutils-recipes-v2",
      JSON.stringify([
        {
          schema: 2,
          id: "share-case",
          name: "Share case",
          steps: [
            {
              id: "find",
              tool: "find-replace",
              impl: "find-replace",
              v: 1,
              values: {
                text: "secret text",
                find: "needle",
                replace: "thread",
                mode: "plain",
                flags: "gi",
                all: true,
              },
            },
          ],
          output: { naming: "{name}.{ext}", deliver: "auto" },
          origin: "user",
          createdAt: 1,
          updatedAt: 1,
        },
      ]),
    )
  })

  await page.goto("/recipes/mine/share-case/edit")
  await expect(page.locator('[data-recipe-editor-ready="true"]')).toBeVisible()
  await page.getByTestId("share-recipe").click()
  await page.getByTestId("confirm-share").click()
  const link = await page.getByTestId("share-url").inputValue()
  expect(link).toContain("/recipes/new#recipe=r2.")

  await page.goto(link)
  await expect(page.locator('[data-recipe-editor-ready="true"]')).toBeVisible()
  await expect(page.getByTestId("recipe-name")).toHaveValue("Share case")
  const find = page.getByTestId("step-0-field-find").getByRole("textbox")
  await expect(find).toHaveValue("cat")

  await page.goto("/recipes/mine/share-case/edit")
  await expect(page.locator('[data-recipe-editor-ready="true"]')).toBeVisible()
  await page.getByTestId("share-recipe").click()
  await page.getByTestId("share-include-text").check()
  await page.getByTestId("confirm-share").click()
  const withText = await page.getByTestId("share-url").inputValue()
  await page.goto(withText)
  await expect(page.locator('[data-recipe-editor-ready="true"]')).toBeVisible()
  await expect(page.getByTestId("step-0-field-find").getByRole("textbox")).toHaveValue("needle")
})

test("builds a two-step recipe with the keyboard", async ({ page }) => {
  await page.goto("/recipes/new")
  await expect(page.locator('[data-recipe-editor-ready="true"]')).toBeVisible()

  await page.getByTestId("add-step").focus()
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("step-palette-search")).toBeFocused()
  await page.keyboard.type("JSON Formatter")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("recipe-step-0")).toContainText("JSON Formatter")

  await page.getByTestId("add-step").focus()
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("step-palette-search")).toBeFocused()
  await page.keyboard.type("JSON to CSV")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("recipe-step-1")).toContainText("JSON to CSV")
  await expect(page.locator("[data-plan-issue]")).toHaveCount(0)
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
  await expect(page.locator(".recipe-log")).toContainText("Image Resizer")
  await expect(page.locator(".recipe-log")).toContainText("Image Compressor")

  const download = page.waitForEvent("download")
  await output.click()
  const saved = await download
  expect(saved.suggestedFilename()).toMatch(/\.(webp|png|jpe?g)$/)
})
