import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
)

const pngFile = (name: string) => ({ name, mimeType: "image/png", buffer: png })

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

const pdfFile = (name: string) => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.from(`%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] >>
endobj
trailer
<< /Root 1 0 R >>
%%EOF
`),
})

const seedRecipes = async (page: Page, recipes: ReadonlyArray<unknown>): Promise<void> => {
  await page.addInitScript((value) => {
    localStorage.setItem("liteutils-recipes-v2", JSON.stringify(value))
  }, recipes)
}

const inlineRecipe = {
  schema: 2,
  id: "daily-digest",
  name: "Daily digest",
  description: "Replace one word, then shout the result.",
  steps: [
    {
      id: "find",
      tool: "find-replace",
      impl: "find-replace",
      v: 1,
      values: { find: "cat", replace: "dog", mode: "plain", flags: "gi", all: true },
      ask: ["replace"],
    },
    {
      id: "shout",
      tool: "case-converter",
      impl: "case-converter",
      v: 1,
      values: { mode: "upper" },
    },
  ],
  output: { naming: "{name}.{ext}", deliver: "auto" },
  origin: "user",
  createdAt: 1,
  updatedAt: 1,
}

const batchRecipe = {
  schema: 2,
  id: "batch-convert",
  name: "Batch converter",
  description: "Convert images one at a time.",
  steps: [
    {
      id: "convert",
      tool: "image-convert",
      impl: "image-convert",
      v: 1,
      mode: "each",
      values: { format: "webp", quality: 90 },
    },
  ],
  output: { naming: "{name}.{ext}", deliver: "auto" },
  origin: "user",
  createdAt: 1,
  updatedAt: 1,
}

test("the library filters cards and runs a saved recipe inline with ask-on-run", async ({
  page,
}) => {
  await seedRecipes(page, [inlineRecipe])
  await page.goto("/recipes")
  await expect(page.locator('[data-recipes-ready="true"]')).toBeVisible()

  const userCards = page.locator('[data-testid="recipe-card"][data-recipe-builtin="false"]')
  await expect(userCards).toHaveCount(1)
  await expect(userCards.first()).toContainText("Daily digest")
  await expect(userCards.first()).toContainText("Find & Replace › Case Converter")

  await page.getByTestId("recipes-filter").fill("daily")
  await expect(userCards).toHaveCount(1)
  await page.getByTestId("recipes-filter").fill("no such recipe")
  await expect(userCards).toHaveCount(0)
  await expect(page.getByText("No saved recipe matches those filters.")).toBeVisible()

  await page.getByTestId("recipes-filter").fill("")
  await userCards.first().getByTestId("recipe-card-run").click()
  await expect(page).toHaveURL(/\/recipes\/mine\/daily-digest\/?$/)
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()

  await page.getByTestId("recipe-run-text").fill("The cat sat.")
  const ask = page.getByTestId("recipe-ask-find-replace")
  await expect(ask).toBeVisible()
  await ask.getByRole("textbox").fill("fox")
  await page.getByTestId("recipe-run-button").click()

  await expect(page.getByTestId("recipe-run-output")).toContainText("THE FOX SAT.", {
    timeout: 60_000,
  })
  await expect(page.getByTestId("recipe-run-progress")).toContainText("Done")
  await expect(page.getByTestId("recipe-run-primary")).toBeEnabled()
})

test("a built-in recipe page renders its copy and Customize saves an editable copy", async ({
  page,
}) => {
  await page.goto("/recipes/clean-dataset")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  await expect(page.locator("h1")).toHaveText("Clean Up a Dataset")
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://liteutils.site/recipes/clean-dataset",
  )
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Trim, deduplicate and normalize a messy CSV, then hand it on as tidy JSON.",
  )
  await expect(page.getByTestId("recipe-run-description")).toBeVisible()
  await expect(page.getByTestId("recipe-faq")).toContainText("What happens to duplicate rows?")
  await expect(page.getByTestId("recipe-builtin-copy")).toContainText("Customize saves")

  await page.getByTestId("recipe-run-customize").click()
  await expect(page).toHaveURL(/\/recipes\/mine\/[^/]+\/edit\/?$/)
  await expect(page.locator('[data-recipe-editor-ready="true"]')).toBeVisible()
  await expect(page.getByTestId("recipe-name")).toHaveValue("Clean Up a Dataset")
  await expect(page.getByTestId("recipe-step-0")).toContainText("CSV Cleaner")
})

test("the audio cleanup recipe is prerendered, in the sitemap and chains native steps", async ({
  page,
}) => {
  const sitemap = readFileSync(path.resolve("apps/web/public/sitemap.xml"), "utf8")
  expect(sitemap).toContain("<loc>https://liteutils.site/recipes/audio-cleanup</loc>")

  await page.goto("/recipes/audio-cleanup")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  await expect(page.locator("h1")).toHaveText("Audio Cleanup")
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://liteutils.site/recipes/audio-cleanup",
  )
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Remove long silent gaps, level the peak, then trim the recording to the section you want.",
  )
  await expect(page.getByTestId("recipe-run-description")).toBeVisible()
  const steps = page.locator("section[aria-labelledby='recipe-steps'] li")
  await expect(steps).toHaveCount(3)
  await expect(steps.nth(0)).toContainText("Remove Silence")
  await expect(steps.nth(1)).toContainText("Audio Normalizer")
  await expect(steps.nth(2)).toContainText("Audio Trimmer")
  await expect(page.getByTestId("recipe-faq")).toContainText("Does this remove background noise?")
  await expect(page.getByTestId("recipe-run-file-input")).toBeVisible()
})

test("the web-ready image recipe is prerendered, searchable and converts a photo", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const sitemap = readFileSync(path.resolve("apps/web/public/sitemap.xml"), "utf8")
  expect(sitemap).toContain("<loc>https://liteutils.site/recipes/web-ready-image</loc>")

  await page.goto("/")
  const dialog = page.getByRole("dialog")
  await expect
    .poll(async () => {
      await page.keyboard.press("Control+k")
      return dialog.count()
    })
    .toBe(1)
  const search = page.getByRole("searchbox")
  await expect(search).toBeFocused()
  await search.fill("web-ready image")
  const result = dialog.locator('a[href="/recipes/web-ready-image"]')
  await expect(result).toBeVisible()
  await result.click()
  await expect(page).toHaveURL(/\/recipes\/web-ready-image\/?$/)

  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  await expect(page.locator("h1")).toHaveText("Web-Ready Image")
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://liteutils.site/recipes/web-ready-image",
  )
  await expect(page.getByTestId("recipe-run-description")).toContainText("Sharpen one photo")
  await expect(page.locator("h2", { hasText: "How to use it" })).toBeVisible()
  await expect(page.getByTestId("recipe-faq")).toContainText(
    "Will sharpening make the photo look harsh?",
  )

  await page.getByTestId("recipe-run-file-input").setInputFiles(pngFile("sample.png"))
  await page.getByTestId("recipe-run-button").click()
  await expect(page.getByTestId("recipe-run-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("recipe-run-progress")).toContainText("Done", {
    timeout: 60_000,
  })
  const block = page.getByTestId("recipe-run-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-sharpen.webp")
  await expect(page.getByTestId("recipe-run-result")).toContainText("WEBP")
})

test("the web-ready photo recipe resizes, strips metadata and encodes WebP", async ({ page }) => {
  test.setTimeout(180_000)
  const sitemap = readFileSync(path.resolve("apps/web/public/sitemap.xml"), "utf8")
  expect(sitemap).toContain("<loc>https://liteutils.site/recipes/web-ready-photo</loc>")

  await page.goto("/recipes/web-ready-photo")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  await expect(page.locator("h1")).toHaveText("Web-Ready Photo")
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://liteutils.site/recipes/web-ready-photo",
  )
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Resize a photo, strip its camera metadata, then encode a lighter WebP for the web.",
  )
  const steps = page.locator("section[aria-labelledby='recipe-steps'] li")
  await expect(steps).toHaveCount(3)
  await expect(steps.nth(0)).toContainText("Image Resizer")
  await expect(steps.nth(1)).toContainText("Remove Metadata")
  await expect(steps.nth(2)).toContainText("Image Compressor")
  await expect(page.getByTestId("recipe-faq")).toContainText(
    "Why strip metadata before the WebP step?",
  )

  await page.getByTestId("recipe-run-file-input").setInputFiles(pngFile("sample.png"))
  await page.getByTestId("recipe-run-button").click()
  await expect(page.getByTestId("recipe-run-result")).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId("recipe-run-progress")).toContainText("Done", {
    timeout: 120_000,
  })
  const block = page.getByTestId("recipe-run-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText(".webp")
})

test("the PDF print pack stamps a header, numbers the page and compresses it", async ({ page }) => {
  test.setTimeout(180_000)
  const sitemap = readFileSync(path.resolve("apps/web/public/sitemap.xml"), "utf8")
  expect(sitemap).toContain("<loc>https://liteutils.site/recipes/pdf-print-pack</loc>")

  await page.goto("/recipes/pdf-print-pack")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  await expect(page.locator("h1")).toHaveText("PDF Print Pack")
  const steps = page.locator("section[aria-labelledby='recipe-steps'] li")
  await expect(steps).toHaveCount(3)
  await expect(steps.nth(0)).toContainText("PDF Header & Footer")
  await expect(steps.nth(1)).toContainText("Add Page Numbers")
  await expect(steps.nth(2)).toContainText("Compress PDF")

  await page.getByTestId("recipe-run-file-input").setInputFiles(pdfFile("pack.pdf"))
  await page.getByTestId("recipe-run-button").click()
  await expect(page.getByTestId("recipe-run-result")).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId("recipe-run-progress")).toContainText("Done", {
    timeout: 120_000,
  })
  const block = page.getByTestId("recipe-run-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("print.pdf")
  await expect(block).toContainText("PDF")
})

test("several files on a one-at-a-time recipe start a background stack", async ({ page }) => {
  test.setTimeout(120_000)
  await seedRecipes(page, [batchRecipe])
  await page.goto("/recipes/mine/batch-convert")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()

  await page
    .getByTestId("recipe-run-file-input")
    .setInputFiles([pngFile("one.png"), pngFile("two.png")])
  await expect(page.getByTestId("recipe-run-input")).toContainText("2 images")

  await page.getByTestId("recipe-run-button").click()
  const stack = page.getByTestId("recipe-run-stack")
  await expect(stack).toBeVisible()
  await expect(stack).toContainText("2 done", { timeout: 90_000 })

  await page.getByTestId("recipe-run-stack-open").click()
  await expect(page).toHaveURL(/\/stacks\/[^/]+$/)
  await expect(page.getByTestId("stack-item-row")).toHaveCount(2)
  await expect(page.locator('[data-testid="stack-item-row"][data-status="done"]')).toHaveCount(2, {
    timeout: 90_000,
  })
})

test("⌘K finds a saved recipe and tool pages list the chains that use them", async ({ page }) => {
  await seedRecipes(page, [inlineRecipe])
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/")

  const dialog = page.getByRole("dialog")
  await expect
    .poll(async () => {
      await page.keyboard.press("Control+k")
      return dialog.count()
    })
    .toBe(1)

  const search = page.getByRole("searchbox")
  await search.fill("daily digest")
  const result = dialog.getByRole("link", { name: "Daily digest" })
  await expect(result).toHaveCount(1)
  await expect(result).toContainText("Daily digest")
  await expect(dialog.getByText("Recipes", { exact: true })).toBeVisible()
  await expect(result).toHaveAttribute("href", "/recipes/mine/daily-digest")

  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/recipes\/mine\/daily-digest\/?$/)
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()

  await page.goto("/tools/find-replace")
  await expect(page.getByTestId("tool-recipe-link")).toContainText("Daily digest")
  await expect(page.getByTestId("tool-recipe-link")).toHaveAttribute(
    "href",
    "/recipes/mine/daily-digest",
  )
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

test("the docs to JSON recipe is prerendered, in the sitemap and runs its four steps", async ({
  page,
}) => {
  const sitemap = readFileSync(path.resolve("apps/web/public/sitemap.xml"), "utf8")
  expect(sitemap).toContain("<loc>https://liteutils.site/recipes/docs-to-json</loc>")

  await page.goto("/recipes/docs-to-json")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  await expect(page.locator("h1")).toHaveText("Docs to JSON")
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://liteutils.site/recipes/docs-to-json",
  )
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Normalize a delimited export, remove duplicate rows and finish with sorted, indented JSON.",
  )
  const steps = page.locator("section[aria-labelledby='recipe-steps'] li")
  await expect(steps).toHaveCount(4)
  await expect(steps.nth(0)).toContainText("CSV Delimiter Converter")
  await expect(steps.nth(1)).toContainText("CSV Studio")
  await expect(steps.nth(2)).toContainText("CSV to JSON")
  await expect(steps.nth(3)).toContainText("JSON Sort Keys")

  await page
    .getByTestId("recipe-run-text")
    .fill("name,role\nAda,Engineer\nAda,Engineer\nGrace,Admiral")
  await page.getByTestId("recipe-run-button").click()
  const result = page.getByTestId("recipe-run-result")
  await expect(result).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("recipe-run-progress")).toContainText("Done", {
    timeout: 60_000,
  })
  await expect(result).toContainText('"name": "Ada"')
  await expect(result).toContainText('"role": "Admiral"')
  expect(((await result.innerText()).match(/Ada/g) ?? []).length).toBe(1)
})

test("the social card recipe generates, resizes and encodes a WebP card", async ({ page }) => {
  test.setTimeout(120_000)
  const sitemap = readFileSync(path.resolve("apps/web/public/sitemap.xml"), "utf8")
  expect(sitemap).toContain("<loc>https://liteutils.site/recipes/social-card</loc>")

  await page.goto("/recipes/social-card")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  await expect(page.locator("h1")).toHaveText("Social Card")
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://liteutils.site/recipes/social-card",
  )
  const steps = page.locator("section[aria-labelledby='recipe-steps'] li")
  await expect(steps).toHaveCount(3)
  await expect(steps.nth(0)).toContainText("Social Image Maker")
  await expect(steps.nth(1)).toContainText("Image Resizer")
  await expect(steps.nth(2)).toContainText("Image Compressor")

  await page.getByTestId("recipe-run-file-input").setInputFiles(pngFile("card-source.png"))
  await page.getByTestId("recipe-run-button").click()
  await expect(page.getByTestId("recipe-run-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("recipe-run-progress")).toContainText("Done", {
    timeout: 60_000,
  })
  const block = page.getByTestId("recipe-run-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText(".webp")
  await expect(page.getByTestId("recipe-run-result")).toContainText("smaller")
})

/** A one-entry DOCX package with a heading and one paragraph. */
const RECIPE_DOCX = Buffer.from(
  "UEsDBBQAAAgIAAAAIQADRIr/zAAAADMBAAARAAAAd29yZC9kb2N1bWVudC54bWxtkLtOxDAQRX9l5J44S4FQlGRFgygRD1Ebe5JYGnussXeT/XsUA0tDc28xR0dX0x+3QHBGyZ7joA5NqwCjZefjPKj3t8ebe3Uc+7VzbE8BY4EtUMzdOqillNRpne2CweSGE8Yt0MQSTMkNy6xXFpeELebs4xxI37btnQ7GR7UrP9ld9k41nqXWa7kQwtqdDQ3qCc0+5KD02OsrU6OML2h9QlhMdHwq+71USr7Zq/kHfwBiawg+WBxMnhAmFigLglRR849B/47Ufw8YvwBQSwECFAAUAAAICAAAACEAA0SK/8wAAAAzAQAAEQAAAAAAAAAAAAAAAAAAAAAAd29yZC9kb2N1bWVudC54bWxQSwUGAAAAAAEAAQA/AAAA+wAAAAAA",
  "base64",
)

test("the office handout recipe converts, numbers and compresses a Word file", async ({ page }) => {
  test.setTimeout(180_000)
  const sitemap = readFileSync(path.resolve("apps/web/public/sitemap.xml"), "utf8")
  expect(sitemap).toContain("<loc>https://liteutils.site/recipes/office-handout</loc>")

  await page.goto("/recipes/office-handout")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  await expect(page.locator("h1")).toHaveText("Office Handout")
  const steps = page.locator("section[aria-labelledby='recipe-steps'] li")
  await expect(steps).toHaveCount(3)
  await expect(steps.nth(0)).toContainText("Word to PDF")
  await expect(steps.nth(1)).toContainText("Add Page Numbers")
  await expect(steps.nth(2)).toContainText("Compress PDF")
  await expect(page.getByTestId("recipe-faq")).toContainText("Will the PDF match the Word layout?")

  await page
    .getByTestId("recipe-run-file-input")
    .setInputFiles({ name: "handout.docx", mimeType: DOCX_MIME, buffer: RECIPE_DOCX })
  await page.getByTestId("recipe-run-button").click()
  await expect(page.getByTestId("recipe-run-result")).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId("recipe-run-progress")).toContainText("Done", {
    timeout: 120_000,
  })
  const block = page.getByTestId("recipe-run-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("handout.pdf")
  await expect(block).toContainText("PDF")
})
