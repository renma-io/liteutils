import { expect, test, type Download, type Page } from "@playwright/test"

test.use({ serviceWorkers: "block" })

const downloadBytes = async (download: Download): Promise<Buffer> => {
  const stream = await download.createReadStream()
  if (stream === null) throw new Error("The download did not expose a stream.")
  const chunks: Array<Buffer> = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}

/** Read the central-directory names without pulling in a ZIP dependency. */
const zipEntryNames = (bytes: Buffer): ReadonlyArray<string> => {
  let end = -1
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65_557); offset -= 1) {
    if (bytes.readUInt32LE(offset) === 0x06054b50) {
      end = offset
      break
    }
  }
  if (end < 0) throw new Error("The download is not a ZIP archive.")
  const count = bytes.readUInt16LE(end + 10)
  let offset = bytes.readUInt32LE(end + 16)
  const names: Array<string> = []
  for (let index = 0; index < count; index += 1) {
    if (bytes.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error(`The central directory is corrupt at entry ${index}.`)
    }
    const nameLength = bytes.readUInt16LE(offset + 28)
    const extraLength = bytes.readUInt16LE(offset + 30)
    const commentLength = bytes.readUInt16LE(offset + 32)
    names.push(bytes.subarray(offset + 46, offset + 46 + nameLength).toString("utf8"))
    offset += 46 + nameLength + extraLength + commentLength
  }
  return names
}

const sample = async (page: Page, copies = 1): Promise<void> => {
  for (let index = 0; index < copies; index += 1) {
    await page.getByTestId("job-sample").click()
    await expect(page.getByTestId("job-file")).toHaveCount(index + 1)
  }
}

/** A second valid one-page PDF, used when a merge test needs two inputs. */
const SECOND_PDF = Buffer.from(
  "JVBERi0xLjcKJYGBgYEKCjYgMCBvYmoKPDwKL0ZpbHRlciAvRmxhdGVEZWNvZGUKL0xlbmd0aCAxMDEKPj4Kc3RyZWFtCnicK+RyCuEyUADBonQufY/UnLLUkszkRF1zA0sLEwsDcwtLBUMjhZA0LiMThRAfLkOwUkMFIyBhYKAQkstlY25sZmpmbOZm5mpmYmRgamBiYmJmpxCSxRWixeUawhXIBQCKHxXzCmVuZHN0cmVhbQplbmRvYmoKCjcgMCBvYmoKPDwKL0ZpbHRlciAvRmxhdGVEZWNvZGUKL1R5cGUgL09ialN0bQovTiA1Ci9GaXJzdCAyNgovTGVuZ3RoIDM2Mgo+PgpzdHJlYW0KeJzVU1FLwzAQfs+vuEd9kKRpm3YyBtvaKshQNkFRfOjaMCojkTaV+e+9a7rJHsRnHz6Su/vucpd8CUCAhCiCEJIUIohDCTGoIILplPHHrw8N/KHc6Y7xu6bu4BWjAtbwxvjS9sZBwGYz9sNdlq7c2x3zSRAQ+ch4aG3dV7qFaZEXhRCJEEJFCCWEzHBdIiYIiTbGZIp7RBKNQF8SChHOMVZ4qMTnUHzgxmN+jityFXEyz41Sb5/OpbNyX0P+1c9kxvjK1lnpNFxk11JIFUihgiBWMnm5xOtodens/x1u6L+x5tcJz965sMYxvum3bjDJGTC+KDtNEeC3ev+pXVOVjOemsnVjdsCfGjM3XXN0nFckwZBsWk2qGnTD17qzfVuhkIg3VKbNqfhVIiYpTp6kE9TuKDX+fL9919VAJTM/uJuNo6m8g3wrXTflwh5Qz4J+gPBAVc+NsY50PijcOOyGLDWqHpO/AY5Mxd0KZW5kc3RyZWFtCmVuZG9iagoKOCAwIG9iago8PAovU2l6ZSA5Ci9Sb290IDIgMCBSCi9JbmZvIDMgMCBSCi9GaWx0ZXIgL0ZsYXRlRGVjb2RlCi9UeXBlIC9YUmVmCi9MZW5ndGggNDAKL1cgWyAxIDIgMiBdCi9JbmRleCBbIDAgOSBdCj4+CnN0cmVhbQp4nBXEsREAIAwDsbfDHS2TMxKrJViFgG6zISk5VVrigHg/XxhhPAOXCmVuZHN0cmVhbQplbmRvYmoKCnN0YXJ0eHJlZgo2NTQKJSVFT0Y=",
  "base64",
)

const dropSecondPdf = async (page: Page): Promise<void> => {
  await page.locator('[data-testid="tool-workspace"]').evaluate((target, bytes) => {
    const binary = atob(bytes)
    const data = Uint8Array.from(binary, (character) => character.charCodeAt(0))
    const transfer = new DataTransfer()
    transfer.items.add(new File([data], "second.pdf", { type: "application/pdf" }))
    target.dispatchEvent(
      new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
    )
  }, SECOND_PDF.toString("base64"))
  await expect(page.getByTestId("job-file")).toHaveCount(2)
}

const SECOND_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nXQAAAAASUVORK5CYII=",
  "base64",
)

/** Drop a second, tiny PNG under a chosen name (a duplicate tests ZIP suffixes). */
const dropSecondPng = async (page: Page, name = "sample.png"): Promise<void> => {
  await page.locator('[data-testid="tool-workspace"]').evaluate(
    (target, payload) => {
      const binary = atob(payload.bytes)
      const data = Uint8Array.from(binary, (character) => character.charCodeAt(0))
      const transfer = new DataTransfer()
      transfer.items.add(new File([data], payload.name, { type: "image/png" }))
      target.dispatchEvent(
        new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
      )
    },
    { bytes: SECOND_PNG.toString("base64"), name },
  )
  await expect(page.getByTestId("job-file")).toHaveCount(2)
}

const workerStarts = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const value = Reflect.get(globalThis, "__liteutilsJobWorkerStarts")
    return typeof value === "number" ? value : 0
  })

/** Drop one text file with a folder-relative path, as a folder pick would. */
const dropRelativeFile = async (
  page: Page,
  name: string,
  relativePath: string,
  text = "inside a folder\n",
): Promise<void> => {
  await page.locator('[data-testid="tool-workspace"]').evaluate(
    (target, payload) => {
      const file = new File([payload.text], payload.name, { type: "text/plain" })
      Object.defineProperty(file, "webkitRelativePath", { value: payload.relativePath })
      const transfer = new DataTransfer()
      transfer.items.add(file)
      target.dispatchEvent(
        new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
      )
    },
    { name, relativePath, text },
  )
  await expect(page.getByTestId("job-file")).toHaveCount(1)
}

/** Drop two files with identical bytes, for duplicate and compare tests. */
const dropIdenticalTextFiles = async (
  page: Page,
  names: readonly [string, string] = ["alpha.txt", "copy.txt"],
): Promise<void> => {
  await page.locator('[data-testid="tool-workspace"]').evaluate((target, fileNames) => {
    const transfer = new DataTransfer()
    for (const name of fileNames) {
      transfer.items.add(new File(["same bytes\n"], name, { type: "text/plain" }))
    }
    target.dispatchEvent(
      new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
    )
  }, names)
  await expect(page.getByTestId("job-file")).toHaveCount(2)
}

const longTasks = async (
  page: Page,
  since: number,
): Promise<{ durations: number[]; starts: number }> => {
  const evidence = await page.evaluate((startedAt) => {
    const observer = Reflect.get(window, "__liteutilsLongTaskObserver")
    if (observer instanceof PerformanceObserver) observer.disconnect()
    const observed = Reflect.get(window, "__liteutilsLongTaskDurations")
    const observedDurations = Array.isArray(observed)
      ? observed.filter((value): value is number => typeof value === "number")
      : []
    const timeline = performance
      .getEntriesByType("longtask")
      .filter((entry) => entry.startTime >= startedAt)
      .map((entry) => entry.duration)
    const starts = Reflect.get(window, "__liteutilsJobWorkerStarts")
    return {
      durations: timeline.length > 0 ? timeline : observedDurations,
      starts: typeof starts === "number" ? starts : 0,
    }
  }, since)
  return { durations: evidence.durations, starts: evidence.starts }
}

test("the ported image resizer runs through its one-step job flow", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-resize")
  await expect(page.getByTestId("job-empty")).toBeVisible()
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.png")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText("Resized sample.png")
  await expect(page.getByTestId("job-result")).toContainText("sample-800x")
})

test("image converter converts the sample and downloads WebP", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-convert")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText("Converted sample.png")
  await expect(page.getByTestId("job-result")).toContainText("640 × 420")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample.webp")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample.webp"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF")
  expect(bytes.subarray(8, 12).toString()).toBe("WEBP")
})

test("image compressor writes a smaller sample and downloads it", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-compress")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText("smaller")
  await expect(page.getByTestId("job-result")).toContainText("WEBP at 75% quality")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-compressed.webp")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-compressed.webp"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF")
  expect(bytes.subarray(8, 12).toString()).toBe("WEBP")
})

test("image rotator turns the sample 90 degrees and downloads it", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-rotate")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText("Rotated sample.png 90° clockwise")
  await expect(page.getByTestId("job-result")).toContainText("640×420 → 420×640")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-rot90.png")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-rot90.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("image watermark stamps the sample and downloads the copy", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-watermark")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText("Stamped “© Liteutils” on sample.png")
  await expect(page.getByTestId("job-result")).toContainText("bottom right, 40% opacity")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-watermark.png")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-watermark.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("batch image processor writes an accurate ZIP of two samples", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/batch-images")
  await sample(page)
  await dropSecondPng(page)
  await expect(page.getByTestId("job-file")).toHaveCount(2)

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("2 of 2 images processed")
  await expect(page.getByTestId("job-result")).toContainText("ZIP: batch-images.zip")
  await expect(page.getByTestId("job-result")).toContainText("sample.webp")
  await expect(page.getByTestId("job-result")).toContainText("sample-2.webp")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("batch-images.zip")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="batch-images.zip"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 2).toString()).toBe("PK")
  expect([...zipEntryNames(bytes)].sort()).toEqual(["sample-2.webp", "sample.webp"])
})

test("image compare builds a side-by-side sample and downloads it", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-compare")
  await sample(page)
  await dropSecondPng(page, "second.png")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText("Side by side: 640×420 each")
  await expect(page.getByTestId("job-result")).toContainText("sample.png vs second.png")
  await expect(page.getByTestId("job-result")).toContainText("scaled from 1×1 to 640×420")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-side-by-side.png")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-side-by-side.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
  expect(bytes.readUInt32BE(16)).toBe(1296)
  expect(bytes.readUInt32BE(20)).toBe(420)
})

test("image palette pulls swatches and CSS from the sample", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-palette")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  const result = page.getByTestId("job-result")
  const swatches = result.locator('[data-block-kind="swatches"]')
  await expect(swatches).toHaveCount(1)
  expect(await swatches.locator("button").count()).toBeGreaterThanOrEqual(2)
  await expect(result).toContainText("#")
  const css = result.locator('[data-block-kind="code"]')
  await expect(css).toContainText(":root {")
  await expect(css).toContainText("--palette-1")
})

test("remove background lifts the sample and downloads a transparent PNG", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/remove-background")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText("Saved with a transparent background")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-transparent.png")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-transparent.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("favicon generator builds a letter fallback ZIP with no file", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/favicon-generator")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("from the letter L.")
  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("letter-L-icons.zip")
})

test("favicon generator builds a sample icon ZIP and downloads it", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/favicon-generator")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("from sample.png.")
  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-icons.zip")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-icons.zip"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 2).toString()).toBe("PK")
  expect([...zipEntryNames(bytes)].sort()).toEqual([
    "favicon-16.png",
    "favicon-32.png",
    "favicon-48.png",
    "favicon.ico",
    "icon-192.png",
    "icon-512.png",
    "site.webmanifest",
  ])
})

test("image to base64 encodes the sample in a worker and downloads the text", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-to-base64")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("data:image/png;base64,")
  expect(await workerStarts(page), "encoding must run in a pooled worker").toBeGreaterThan(0)

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-base64.txt")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-base64.txt"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  const text = bytes.toString("utf8")
  const prefix = "data:image/png;base64,"
  expect(text.startsWith(prefix)).toBe(true)
  const decoded = Buffer.from(text.slice(prefix.length), "base64")
  expect(decoded.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("pdf merge runs in a pooled worker without main-thread long tasks", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/pdf-merge")
  await sample(page)
  await dropSecondPdf(page)

  const startedAt = await page.evaluate(() => {
    const durations: Array<number> = []
    Reflect.set(window, "__liteutilsLongTaskDurations", durations)
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) durations.push(entry.duration)
    })
    observer.observe({ entryTypes: ["longtask"] })
    Reflect.set(window, "__liteutilsLongTaskObserver", observer)
    return performance.now()
  })

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 150_000 })
  await expect(page.getByTestId("job-result")).toContainText("Merged 2 PDFs into merged.pdf.")
  await page.waitForTimeout(250)

  const evidence = await longTasks(page, startedAt)
  const total = evidence.durations.reduce((sum, duration) => sum + duration, 0)
  expect(evidence.starts, "the merge must start a pooled worker").toBeGreaterThan(0)
  expect(total, `main-thread long tasks: ${evidence.durations.join(", ")} ms`).toBeLessThan(200)

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="merged.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

test("pdf split writes one PDF per range from a sample", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-split")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Split sample.pdf (3 pages) into 2 PDFs:",
  )
  await expect(page.getByTestId("job-result")).toContainText("sample-pages-1-2.pdf")
  await expect(page.getByTestId("job-result")).toContainText("sample-page-3.pdf")
  expect(await workerStarts(page), "the split must run in a pooled worker").toBeGreaterThan(0)

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="sample-pages-1-2.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

test("pdf compress keeps text selectable and downloads the new file", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-compress")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Compressed sample.pdf:")
  await expect(page.getByTestId("job-result")).toContainText("Text stays selectable.")
  expect(await workerStarts(page), "compression must run in a pooled worker").toBeGreaterThan(0)

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="compressed.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

test("pdf flatten exports a sample without interactive fields", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-flatten")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "No interactive form fields were found",
  )
  expect(await workerStarts(page), "flattening must run in a pooled worker").toBeGreaterThan(0)

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="flat.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

test("pdf page numbers stamp the sample and download the copy", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-page-numbers")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Numbered 3 of 3 pages")
  await expect(page.getByTestId("job-result")).toContainText("Page 1 of 3")
  expect(await workerStarts(page), "numbering must run in a pooled worker").toBeGreaterThan(0)

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="numbered.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

test("pdf watermark stamps the sample and downloads the copy", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-watermark")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Stamped “DRAFT” across 3 pages")
  await expect(page.getByTestId("job-result")).toContainText("watermarked.pdf")
  expect(await workerStarts(page), "stamping must run in a pooled worker").toBeGreaterThan(0)

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="watermarked.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

test("images to pdf combines the sample on the main thread", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/images-to-pdf")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.png")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Combined 1 image into images.pdf.")
  await expect(page.getByTestId("job-result")).toContainText("1 page · A4 auto orientation")

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="images.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

test("zip creator keeps a dropped folder path on the main thread", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/zip-create")
  await dropRelativeFile(page, "notes.txt", "trip/notes.txt")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Zip Box · 1 file")
  expect(await workerStarts(page), "zip-create needs the main thread for folder paths").toBe(0)

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("archive.zip")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="archive.zip"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 2).toString()).toBe("PK")
  expect(zipEntryNames(bytes)).toEqual(["trip/notes.txt"])
})

test("zip extractor writes selected sample entries in a pooled worker", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/zip-tool")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.zip")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Zip Open · sample.zip")
  await expect(page.getByTestId("job-result")).toContainText("3 files · 2 folders")
  expect(await workerStarts(page), "extraction must run in a pooled worker").toBeGreaterThan(0)

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-selected.zip")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-selected.zip"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect([...zipEntryNames(bytes)].sort()).toEqual([
    "data/people.csv",
    "notes/readme.txt",
    "notes/recipe.txt",
  ])
})

test("archive browser draws the sample tree in a pooled worker", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/zip-browser")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.zip")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Archive Look · sample.zip")
  await expect(page.getByTestId("job-result")).toContainText("notes/")
  await expect(page.getByTestId("job-result")).toContainText("readme.txt")
  await expect(page.getByTestId("job-result")).toContainText("data/")
  expect(await workerStarts(page), "browsing must run in a pooled worker").toBeGreaterThan(0)
})

test("batch rename writes renamed copies on the main thread", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/batch-rename")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.zip")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Batch Rename · 1 file")
  await expect(page.getByTestId("job-result")).toContainText("sample-001.zip")
  expect(await workerStarts(page), "batch-rename needs the main thread for folder paths").toBe(0)

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("renamed.zip")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="renamed.zip"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(zipEntryNames(bytes)).toEqual(["sample-001.zip"])
})

test("duplicate finder groups identical bytes in a pooled worker", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/duplicate-files")
  await dropIdenticalTextFiles(page)

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "2 files checked · names never compared",
  )
  await expect(page.getByTestId("job-result")).toContainText("Found 1 duplicate group")
  await expect(page.getByTestId("job-result")).toContainText("alpha.txt")
  await expect(page.getByTestId("job-result")).toContainText("copy.txt")
  expect(await workerStarts(page), "hashing must run in a pooled worker").toBeGreaterThan(0)
})

test("file compare matches identical bytes in a pooled worker", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/file-compare")
  await dropIdenticalTextFiles(page, ["left.txt", "right.txt"])

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Identical: yes.")
  await expect(page.getByTestId("job-result")).toContainText("byte-for-byte the same")
  expect(await workerStarts(page), "comparison must run in a pooled worker").toBeGreaterThan(0)
})

test("file hash prints a SHA-256 checksum in a pooled worker", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/file-hash")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.zip")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Checksum · SHA-256")
  await expect(page.getByTestId("job-result")).toContainText(/[0-9a-f]{64}/)
  expect(await workerStarts(page), "hashing must run in a pooled worker").toBeGreaterThan(0)
})

test("hex viewer dumps the sample bytes in a pooled worker", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/hex-viewer")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.zip")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Hex Peek · sample.zip")
  await expect(page.getByTestId("job-result")).toContainText("00000000  50 4b 03 04")
  await expect(page.getByTestId("job-result")).toContainText("Whole file shown.")
  expect(await workerStarts(page), "the dump must run in a pooled worker").toBeGreaterThan(0)
})

test("file inspector reads the sample signature in a pooled worker", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/file-inspector")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.zip")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("File Peek · sample.zip")
  await expect(page.getByTestId("job-result")).toContainText("Type: ZIP archive")
  await expect(page.getByTestId("job-result")).toContainText("0x0000  50 4b 03 04")
  expect(await workerStarts(page), "inspection must run in a pooled worker").toBeGreaterThan(0)
})

test("file type detector lists the sample content type in a pooled worker", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/file-type-detector")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.zip")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Type Sniff · content only")
  await expect(page.getByTestId("job-result")).toContainText("1 file checked")
  await expect(page.getByTestId("job-result")).toContainText("Type: ZIP archive")
  expect(await workerStarts(page), "type sniffing must run in a pooled worker").toBeGreaterThan(0)
})

test("audio converter writes a WAV from the sample", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/audio-converter")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.wav")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Converted sample.wav")
  await expect(page.getByTestId("job-result")).toContainText("16-bit PCM")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample.wav"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF")
  expect(bytes.subarray(8, 12).toString()).toBe("WAVE")
  expect(bytes.length).toBeGreaterThan(44)
  expect(bytes.readUInt16LE(20)).toBe(1)
})

test("audio normalizer raises the sample peak and downloads a WAV", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/normalize-audio")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.wav")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Normalized sample.wav")
  await expect(page.getByTestId("job-result")).toContainText("dBFS → -1.0 dBFS")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-normalized.wav"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF")
  expect(bytes.subarray(8, 12).toString()).toBe("WAVE")
  expect(bytes.length).toBeGreaterThan(44)
})
