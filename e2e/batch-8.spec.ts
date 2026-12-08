import { expect, test, type Download, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

test.use({ serviceWorkers: "block" })

const downloadBytes = async (download: Download): Promise<Buffer> => {
  const stream = await download.createReadStream()
  if (stream === null) throw new Error("The download did not expose a stream.")
  const chunks: Array<Buffer> = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}

const SECOND_IMAGE = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#2A9D8F"/><circle cx="60" cy="40" r="24" fill="#F4A261"/></svg>',
)

const dropBytes = async (page: Page, name: string, bytes: Buffer, mime: string): Promise<void> => {
  await page.locator('[data-testid="tool-workspace"]').evaluate(
    (target, payload) => {
      const binary = atob(payload.base64)
      const data = Uint8Array.from(binary, (character) => character.charCodeAt(0))
      const transfer = new DataTransfer()
      transfer.items.add(new File([data], payload.name, { type: payload.mime }))
      target.dispatchEvent(
        new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
      )
    },
    { name, base64: bytes.toString("base64"), mime },
  )
}

const sample = async (page: Page, copies = 1): Promise<void> => {
  for (let index = 0; index < copies; index += 1) {
    await page.getByTestId("job-sample").click()
    await expect(page.getByTestId("job-file")).toHaveCount(index + 1)
  }
}

const runJob = async (page: Page): Promise<void> => {
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 120_000 })
}

/** A one-page PDF with one 64 × 64 quadrant image, generated once with pdf-lib. */
const IMAGE_PDF = readFileSync(path.resolve("e2e/fixtures/pdf-image.pdf"))

/** A short mono 16-bit PCM WAV, enough for the audio decoders. */
const wavBytes = (): Buffer => {
  const sampleRate = 8000
  const frames = sampleRate / 4
  const data = Buffer.alloc(frames * 2)
  for (let index = 0; index < frames; index += 1) {
    data.writeInt16LE(
      Math.round(Math.sin((index / sampleRate) * 440 * Math.PI * 2) * 8000),
      index * 2,
    )
  }
  const header = Buffer.alloc(44)
  header.write("RIFF", 0, "ascii")
  header.writeUInt32LE(36 + data.length, 4)
  header.write("WAVE", 8, "ascii")
  header.write("fmt ", 12, "ascii")
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write("data", 36, "ascii")
  header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

const FONT_BYTES = readFileSync(path.resolve("e2e/fixtures/ibm-plex-mono-latin-400.woff2"))

test("image color blindness checks an extracted palette", async ({ page }) => {
  await page.goto("/tools/image-color-blindness")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(code).toContainText("Color blind preview · 3 colors")
  await expect(code).toContainText("protanopia")
  await page.getByRole("combobox", { name: "Preview" }).click()
  await page.getByRole("option", { name: "Deuteranopia", exact: true }).click()
  await expect(code).toContainText("deuteranopia")
  await expect(code).not.toContainText("protanopia")
})

test("color extractor lists the sampled values and copy-ready CSS", async ({ page }) => {
  await page.goto("/tools/color-extractor")
  await sample(page)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result.locator('[data-block-kind="code"]')).toContainText("--palette-1:")
  await expect(result.locator('[data-block-kind="table"]')).toContainText("HSL")
  await expect(result.locator('[data-block-kind="table"]')).toContainText("#F4F0E8")
})

test("image optimizer caps the long side and writes a WebP", async ({ page }) => {
  await page.goto("/tools/image-optimizer")
  await sample(page)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("Dimensions")
  await expect(result).toContainText("640 × 420 px")
  const block = result.locator('[data-block-kind="file"]').first()
  await expect(block).toContainText(".webp")
  const download = page.waitForEvent("download")
  await block.locator("a[download]").click()
  const bytes = await downloadBytes(await download)
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF")
  expect(bytes.subarray(8, 12).toString()).toBe("WEBP")
})

test("contact sheet lays two images into one labelled grid", async ({ page }) => {
  await page.goto("/tools/contact-sheet")
  await sample(page)
  await dropBytes(page, "second.svg", SECOND_IMAGE, "image/svg+xml")
  await expect(page.getByTestId("job-file")).toHaveCount(2)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("contact-sheet.png")
  await expect(result).toContainText("Grid")
  const block = result.locator('[data-block-kind="file"]').first()
  const download = page.waitForEvent("download")
  await block.locator("a[download]").click()
  const bytes = await downloadBytes(await download)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("image to ASCII turns the sample into monospaced art", async ({ page }) => {
  await page.goto("/tools/image-to-ascii")
  await sample(page)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("33 lines")
  const code = result.locator('[data-block-kind="code"]').first()
  const art = await code.innerText()
  expect(art.length).toBeGreaterThan(1000)
  expect(art).toContain("=")
})

test("image splitter writes every tile", async ({ page }) => {
  await page.goto("/tools/image-split")
  await sample(page)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("Tiles")
  await expect(result).toContainText("9")
  await expect(result.locator('[data-block-kind="file"]')).toHaveCount(9)
  await expect(result).toContainText("sample-r1c1.png")
  await expect(result).toContainText("sample-r3c3.png")
})

test("image viewer opens the sample and zooms without uploading", async ({ page }) => {
  await page.goto("/tools/image-viewer")
  await page.getByTestId("workspace-sample").click()
  await expect(page.getByTestId("workspace-image-preview")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("workspace-image-preview-img")).toHaveAttribute("src", /^blob:/u)
  await page.getByTestId("workspace-action-zoom-in").click()
  await expect(page.getByTestId("status-line")).toContainText("125%")
  await expect(page.getByTestId("workspace-action-next")).toBeDisabled()
})

test("PDF image extractor pulls the embedded image out of a PDF", async ({ page }) => {
  await page.goto("/tools/pdf-images")
  await dropBytes(page, "image-fixture.pdf", IMAGE_PDF, "application/pdf")
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("Extracted 1 image")
  const block = result.locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("image-fixture-image-p1-1.png")
  const download = page.waitForEvent("download")
  await block.locator("a[download]").click()
  const bytes = await downloadBytes(await download)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("placeholder image generator runs with no input", async ({ page }) => {
  await page.goto("/tools/placeholder-image")
  await runJob(page)
  const result = page.getByTestId("job-result")
  const block = result.locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("placeholder.png")
  const download = page.waitForEvent("download")
  await block.locator("a[download]").click()
  const bytes = await downloadBytes(await download)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("sprite sheet packs frames and emits an atlas", async ({ page }) => {
  await page.goto("/tools/sprite-sheet-generator")
  await sample(page)
  await dropBytes(page, "second.svg", SECOND_IMAGE, "image/svg+xml")
  await expect(page.getByTestId("job-file")).toHaveCount(2)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("spritesheet.png")
  await expect(result).toContainText("Atlas JSON included")
  await expect(result.locator('[data-block-kind="code"]')).toContainText('"frames"')
})

test("audio inspector reports levels without a file output", async ({ page }) => {
  await page.goto("/tools/audio-inspector")
  await sample(page)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("Audio Inspector")
  await expect(result).toContainText("Peak")
  await expect(result).toContainText("Sample rate")
  await expect(result.locator('[data-block-kind="file"]')).toHaveCount(0)
})

test("audio joiner concatenates two tracks into a WAV", async ({ page }) => {
  await page.goto("/tools/audio-joiner")
  const wav = wavBytes()
  await dropBytes(page, "one.wav", wav, "audio/wav")
  await expect(page.getByTestId("job-file")).toHaveCount(1)
  await dropBytes(page, "two.wav", wav, "audio/wav")
  await expect(page.getByTestId("job-file")).toHaveCount(2)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("Joined 2 tracks")
  const block = result.locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("joined.wav")
  const download = page.waitForEvent("download")
  await block.locator("a[download]").click()
  const bytes = await downloadBytes(await download)
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF")
  expect(bytes.subarray(8, 12).toString()).toBe("WAVE")
})

test("audio spectrogram renders a PNG", async ({ page }) => {
  await page.goto("/tools/audio-spectrogram")
  await sample(page)
  await runJob(page)
  const result = page.getByTestId("job-result")
  const block = result.locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("spectrogram.png")
  const download = page.waitForEvent("download")
  await block.locator("a[download]").click()
  const bytes = await downloadBytes(await download)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("aspect ratio calculator reports the ratio and the matching height", async ({ page }) => {
  await page.goto("/tools/aspect-ratio")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const metric = page.locator('[data-compute-result] [data-block-kind="metric"]').first()
  await expect(metric).toContainText("16:9")
  await page.getByRole("textbox", { name: "New width" }).fill("1280")
  await expect(
    page.locator('[data-compute-result] [data-block-kind="metric"]').nth(1),
  ).toContainText("720 px")
})

test("font inspector previews a local WOFF2 and reads what it can", async ({ page }) => {
  await page.goto("/tools/font-inspector")
  await dropBytes(page, "ibm-plex-mono.woff2", FONT_BYTES, "font/woff2")
  await runJob(page)
  const result = page.getByTestId("job-result")
  const block = result.locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("font-preview.png")
  await expect(result).toContainText("Container: woff2")
  const download = page.waitForEvent("download")
  await block.locator("a[download]").click()
  const bytes = await downloadBytes(await download)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("font pairing previews three stacks and changes mood", async ({ page }) => {
  await page.goto("/tools/font-pairing")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  await expect(
    page
      .frameLocator('[data-compute-result] [data-block-kind="html"] iframe')
      .getByRole("heading", { name: "Make it clear." }),
  ).toHaveCount(3)
  await page.getByRole("button", { name: "Technical", exact: true }).click()
  await expect(page.locator('[data-compute-result] [data-block-kind="table"]')).toContainText(
    "Terminal",
  )
})

test("spacing calculator writes CSS and follows the base unit", async ({ page }) => {
  await page.goto("/tools/spacing-calculator")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(code).toContainText("--space-1: 0.25rem;")
  await page.getByRole("textbox", { name: "Base unit" }).fill("8")
  await expect(code).toContainText("--space-1: 0.5rem;")
})

test("file size analyzer lists loose files from largest to smallest", async ({ page }) => {
  await page.goto("/tools/file-size-analyzer")
  await dropBytes(page, "small.txt", Buffer.from("abc"), "text/plain")
  await dropBytes(page, "large.bin", Buffer.from("0123456789"), "application/octet-stream")
  await expect(page.getByTestId("job-file")).toHaveCount(2)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("File Size Analyzer")
  expect((await result.innerText()).indexOf("large.bin")).toBeLessThan(
    (await result.innerText()).indexOf("small.txt"),
  )
  await expect(result).toContainText("13 B total")
})

test("YAML formatter formats and names a duplicate key", async ({ page }) => {
  await page.goto("/tools/yaml-formatter")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  await expect(page.locator('[data-compute-result] [data-block-kind="code"]')).toContainText(
    "name: Liteutils",
  )
  await page.getByRole("textbox", { name: "YAML or JSON" }).fill("a: 1\na: 2")
  await expect(page.locator('[data-compute-result] [data-block-kind="notice"]')).toContainText(
    "Duplicate key",
  )
})

test("YAML to JSON converts in both directions", async ({ page }) => {
  await page.goto("/tools/yaml-json")
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(code).toContainText('"name": "Liteutils"')
  await page.getByRole("combobox", { name: "Mode" }).click()
  await page.getByRole("option", { name: "JSON to YAML", exact: true }).click()
  await page.getByRole("textbox", { name: "YAML or JSON" }).fill('{"b":2,"a":[true,null]}')
  await expect(code).toContainText("- true")
  await expect(code).toContainText("- null")
  await expect(code).toContainText("b: 2")
})

test("the PDF image contact sheet recipe extracts, packs and downloads", async ({ page }) => {
  test.setTimeout(180_000)
  const sitemap = readFileSync(path.resolve("apps/web/public/sitemap.xml"), "utf8")
  expect(sitemap).toContain("<loc>https://liteutils.site/recipes/pdf-image-contact-sheet</loc>")
  await page.goto("/recipes/pdf-image-contact-sheet")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  const steps = page.locator("section[aria-labelledby='recipe-steps'] li")
  await expect(steps).toHaveCount(2)
  await expect(steps.nth(0)).toContainText("Extract PDF Images")
  await expect(steps.nth(1)).toContainText("Contact Sheet")
  await page.getByTestId("recipe-run-file-input").setInputFiles({
    name: "image-fixture.pdf",
    mimeType: "application/pdf",
    buffer: IMAGE_PDF,
  })
  await page.getByTestId("recipe-run-button").click()
  await expect(page.getByTestId("recipe-run-result")).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId("recipe-run-progress")).toContainText("Done", {
    timeout: 120_000,
  })
  const block = page.getByTestId("recipe-run-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("pdf-contact-sheet.png")
})
