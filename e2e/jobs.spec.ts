import { expect, test, type Download, type Page } from "@playwright/test"
import { crc32 } from "node:zlib"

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

/** A tiny one-page PDF with two embedded files for the attachment extractor. */
const ATTACHMENT_PDF = Buffer.from(
  "JVBERi0xLjcKJYGBgYEKCjcgMCBvYmoKPDwKL1R5cGUgL0VtYmVkZGVkRmlsZQovU3VidHlwZSAvdGV4dCMyRnBsYWluCi9QYXJhbXMgPDwKL1NpemUgMTUKPj4KL0ZpbHRlciAvRmxhdGVEZWNvZGUKL0xlbmd0aCAyMwo+PgpzdHJlYW0KeJwLSk1MUchNVUjLLCou0eMCACk3BO8KZW5kc3RyZWFtCmVuZG9iagoKOCAwIG9iago8PAovVHlwZSAvRW1iZWRkZWRGaWxlCi9TdWJ0eXBlIC90ZXh0IzJGY3N2Ci9QYXJhbXMgPDwKL1NpemUgMjMKPj4KL0ZpbHRlciAvRmxhdGVEZWNvZGUKL0xlbmd0aCAzMQo+PgpzdHJlYW0KeJzLS8xN1SnKz0nlckxJ1HHNS8/MS00t4gIAYd0H8wplbmRzdHJlYW0KZW5kb2JqCgo5IDAgb2JqCjw8Ci9GaWx0ZXIgL0ZsYXRlRGVjb2RlCi9UeXBlIC9PYmpTdG0KL04gNgovRmlyc3QgMzMKL0xlbmd0aCA0MTcKPj4Kc3RyZWFtCnic1ZNRT8IwEMff9ynuEV9o15V2M4QEYX0xGmL0ReLDpA0hAUq2YfTbe7cbAR+MifHFbM3R9Xr3+5d/U5CgQGvIQBUZaLDawghypcBAYSSMx4l4/DgEEItqHZpE3G58A0vMlPAAL4mYxeO+hTSZTJJz7qxqq21cJ7wJUkpOxH21wwlllbvX4H3wbrPtv/DaEsaudE5KU+LAaDXGEcZMSkVzxXOT4qC1Oc9Vybk2pzhBCYR3KqZ5g+1jV0j2hU6/Z+dCJuOG1kzwFFgnysNXTB0ycvGLFRKwqKM/rkJ9atoVpYYGi877BgUOVICvVEhq8p5acz41zaYMSMNY3tOBU+6o399DEjydAOXq/EKM7nuVXEP9xFOgtLvo51UbYDC/VlKZVEmbZlmh8+cr/JfrULXx/4rr+Ddx/63CL/Yl15J360DWZvM+hCYe6xXblaxwF/ymuonvaAiJDxIDEpwNwaU6hx/CKhEOBvvYhkYgit+FYfve4sE+uT+yPF4q190kB7YjZsd+Q+LxgopDiIdtGK6at68gv78uFxD5BcQnTUb/MQplbmRzdHJlYW0KZW5kb2JqCgoxMCAwIG9iago8PAovU2l6ZSAxMQovUm9vdCAyIDAgUgovSW5mbyAzIDAgUgovRmlsdGVyIC9GbGF0ZURlY29kZQovVHlwZSAvWFJlZgovTGVuZ3RoIDQ0Ci9XIFsgMSAyIDIgXQovSW5kZXggWyAwIDExIF0KPj4Kc3RyZWFtCnicFcSxAQAgCASxe9DCzvHsnNEJkU8RoCpY4OTCpRtuig3idTpdXvh/7wPQCmVuZHN0cmVhbQplbmRvYmoKCnN0YXJ0eHJlZgo4NjMKJSVFT0Y=",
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

/** A valid single-frame GIF, used to exercise the ImageDecoder fallback notice. */
const TINY_GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64")

/** Drop a file from bytes generated by the test, without adding a fixture to the app. */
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
  await expect(page.getByTestId("job-file")).toHaveCount(1)
}

/** True when a 16-bit PCM WAV's data chunk contains at least one non-zero sample. */
const wavHasSound = (bytes: Buffer): boolean => {
  const dataSize = Math.min(bytes.readUInt32LE(40), Math.max(0, bytes.length - 44))
  for (let offset = 44; offset + 1 < 44 + dataSize; offset += 2) {
    if (bytes.readInt16LE(offset) !== 0) return true
  }
  return false
}

/**
 * Generate a short WebM with a real oscillator track, drop it into the
 * workspace, and leave it staged. The app's global video sample is silent, so
 * this keeps the audio-extraction path honest without changing the sample.
 */
const dropRecordedClipWithAudio = async (page: Page): Promise<void> => {
  await page.locator('[data-testid="tool-workspace"]').evaluate(async (target) => {
    const canvas = document.createElement("canvas")
    canvas.width = 64
    canvas.height = 36
    const context = canvas.getContext("2d")
    if (context === null) throw new Error("Canvas 2D is unavailable.")
    const videoStream = canvas.captureStream(10)
    const audioContext = new AudioContext()
    if (audioContext.state !== "running") await audioContext.resume().catch(() => undefined)
    const oscillator = audioContext.createOscillator()
    const destination = audioContext.createMediaStreamDestination()
    oscillator.frequency.value = 440
    oscillator.connect(destination)
    oscillator.start()

    const stream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...destination.stream.getAudioTracks(),
    ])
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : "video/webm"
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64_000 })
    const chunks: Array<Blob> = []
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    const stopped = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve()
      recorder.onerror = () => reject(new Error("The fixture recorder failed."))
    })
    recorder.start(100)
    const startedAt = performance.now()
    await new Promise<void>((resolve) => {
      const draw = () => {
        context.fillStyle = "#2A9D8F"
        context.fillRect(0, 0, canvas.width, canvas.height)
        if (performance.now() - startedAt < 800) requestAnimationFrame(draw)
        else resolve()
      }
      draw()
    })
    recorder.stop()
    await stopped
    oscillator.stop()
    await audioContext.close()
    stream.getTracks().forEach((track) => track.stop())

    const file = new File(chunks, "sound-clip.webm", { type: "video/webm" })
    const transfer = new DataTransfer()
    transfer.items.add(file)
    target.dispatchEvent(
      new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
    )
  })
  await expect(page.getByTestId("job-file")).toHaveCount(1)
}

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
  expectedCount = 1,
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
  await expect(page.getByTestId("job-file")).toHaveCount(expectedCount)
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

test("the PNG to JPG preset locks the format and downloads a JPEG", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/png-to-jpg")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText("Converted sample.png")
  await expect(page.getByTestId("job-result")).toContainText("to JPG")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample.jpg")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample.jpg"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 3).toString("hex")).toBe("ffd8ff")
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

test("the sepia preset applies the shared image effect and downloads a PNG", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/sepia-filter")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Applied Sepia to sample.png and saved sample-sepia.png.",
  )
  await expect(page.getByTestId("job-result")).toContainText("640 × 420")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-sepia.png")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-sepia.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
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

test("social image maker builds a locked Instagram post PNG with no photo", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/instagram-post-image")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Generated instagram-post-image.png at 1080 × 1080 with a gradient background.",
  )

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("instagram-post-image.png")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="instagram-post-image.png"]').click()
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

test("batch compressor keeps dimensions and writes a WebP ZIP", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/batch-compress")
  await sample(page)

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("1 of 1 images processed")
  await expect(page.getByTestId("job-result")).toContainText("ZIP: compressed-images.zip")
  await expect(page.getByTestId("job-result")).toContainText("640×420 → 640×420")
  await expect(page.getByTestId("job-result")).toContainText("sample.webp")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("compressed-images.zip")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="compressed-images.zip"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 2).toString()).toBe("PK")
})

test("batch crop writes a two-image ZIP with collision-free names", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/batch-crop")
  await sample(page)
  await dropSecondPng(page)
  await expect(page.getByTestId("job-file")).toHaveCount(2)

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("2 of 2 images")
  await expect(page.getByTestId("job-result")).toContainText("ZIP: batch-crop.zip")
  await expect(page.getByTestId("job-result")).toContainText("sample-crop-1x1.png")
  await expect(page.getByTestId("job-result")).toContainText("sample-crop-1x1-2.png")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("batch-crop.zip")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="batch-crop.zip"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 2).toString()).toBe("PK")
  expect([...zipEntryNames(bytes)].sort()).toEqual(["sample-crop-1x1-2.png", "sample-crop-1x1.png"])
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

test("remove white background keys the sample and downloads a transparent PNG", async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.goto("/tools/remove-white-background")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText("near #FFFFFF")
  await expect(page.getByTestId("job-result")).toContainText("Saved with a transparent background")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("sample-no-white.png")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-no-white.png"]').click()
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

test("image to ICO packs the sample into one favicon.ico", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-to-ico")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Generated favicon.ico from sample.png.",
  )
  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("favicon.ico")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="favicon.ico"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.readUInt16LE(0)).toBe(0)
  expect(bytes.readUInt16LE(2)).toBe(1)
  expect(bytes.readUInt16LE(4)).toBe(3)
})

test("tone generator synthesizes a WAV with no input file", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/tone-generator")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Generated a 440 Hz sine tone")
  expect(await workerStarts(page), "tone synthesis must run in a pooled worker").toBeGreaterThan(0)

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("tone-440hz.wav")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="tone-440hz.wav"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF")
  expect(bytes.subarray(8, 12).toString()).toBe("WAVE")
  expect(bytes.readUInt16LE(22)).toBe(1)
  expect(bytes.readUInt32LE(24)).toBe(44_100)
  expect(bytes.readUInt32LE(40)).toBe(2 * 44_100 * 2)
  expect(wavHasSound(bytes)).toBe(true)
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

test("pdf booklet imposes the sample into a printable PDF", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-booklet")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Imposed sample.pdf (3 pages) as a 1-sheet booklet",
  )
  await expect(page.getByTestId("job-result")).toContainText("1 blank page was added")
  expect(await workerStarts(page), "the booklet must run in a pooled worker").toBeGreaterThan(0)

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="sample-booklet.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

test("pdf interleave pairs a sample with a second scan", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-interleave")
  await sample(page)
  await dropSecondPdf(page)

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Interleaved sample.pdf and second.pdf",
  )
  expect(await workerStarts(page), "interleaving must run in a pooled worker").toBeGreaterThan(0)

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="sample-interleaved.pdf"]').click()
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

test("pdf extract pulls a page range into one new PDF", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-extract")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")
  await jobTextField(page, "ranges").fill("1-2")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Extracted pages 1-2 from sample.pdf (3 pages) into 1 PDF:",
  )
  await expect(page.getByTestId("job-result")).toContainText("sample-pages-1-2.pdf")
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

test("pitch shifter raises the sample pitch and downloads a WAV", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/audio-pitch")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.wav")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Shifted pitch in sample.wav")
  await expect(page.getByTestId("job-result")).toContainText("Pitch: +7 semitones")
  await expect(page.getByTestId("job-result")).toContainText("duration kept")
  expect(await workerStarts(page), "audio processing stays on the main thread").toBe(0)

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-pitch.wav"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF")
  expect(bytes.subarray(8, 12).toString()).toBe("WAVE")
  expect(bytes.readUInt16LE(22)).toBe(1)
  const sampleRate = bytes.readUInt32LE(24)
  const duration = bytes.readUInt32LE(40) / (sampleRate * 2)
  expect(duration).toBeCloseTo(2, 1)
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

test("audio extractor writes WAV from the sample and a recorded soundtrack", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/extract-audio")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.wav")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Extracted audio from sample.wav")
  const firstDownload = page.waitForEvent("download")
  await page
    .getByTestId("job-result")
    .locator('[data-block-kind="file"]')
    .first()
    .locator('a[download="sample.wav"]')
    .click()
  const firstBytes = await downloadBytes(await firstDownload)
  expect(firstBytes.subarray(0, 4).toString()).toBe("RIFF")
  expect(firstBytes.subarray(8, 12).toString()).toBe("WAVE")

  await page.getByTestId("job-start-over").click()
  await expect(page.getByTestId("job-empty")).toBeVisible()
  await dropRecordedClipWithAudio(page)
  await expect(page.getByTestId("job-file")).toContainText("sound-clip.webm")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Extracted audio from sound-clip.webm")
  await expect(page.getByTestId("job-result")).toContainText("The video is not kept")
  const secondDownload = page.waitForEvent("download")
  await page
    .getByTestId("job-result")
    .locator('[data-block-kind="file"]')
    .first()
    .locator('a[download="sound-clip.wav"]')
    .click()
  const secondBytes = await downloadBytes(await secondDownload)
  expect(secondBytes.subarray(0, 4).toString()).toBe("RIFF")
  expect(wavHasSound(secondBytes), "the recorded oscillator must survive extraction").toBe(true)
})

test("waveform renderer draws the sample audio and downloads a PNG", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/audio-waveform")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.wav")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Rendered sample.wav")
  await expect(page.getByTestId("job-result")).toContainText("1200 × 320 px")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-waveform.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  )
  expect(bytes.readUInt32BE(16)).toBe(1200)
  expect(bytes.readUInt32BE(20)).toBe(320)
})

test("GIF frame extractor writes a ZIP and falls back to the first GIF frame", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/gif-frames")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.webm")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Split sample.webm at 2 fps")
  const zipDownload = page.waitForEvent("download")
  await page
    .getByTestId("job-result")
    .locator('[data-block-kind="file"]')
    .first()
    .locator('a[download="sample-frames.zip"]')
    .click()
  const archive = await downloadBytes(await zipDownload)
  expect(archive.readUInt32LE(0)).toBe(0x04034b50)
  const names = zipEntryNames(archive)
  expect(names.length).toBeGreaterThan(1)
  expect(names.every((name) => /^frame-\d{3}\.png$/u.test(name))).toBe(true)

  await page.getByTestId("job-start-over").click()
  await expect(page.getByTestId("job-empty")).toBeVisible()
  // A secure localhost exposes ImageDecoder; hide it to prove the feature-detect fallback.
  await page.evaluate(() => {
    Object.defineProperty(globalThis, "ImageDecoder", { value: undefined, configurable: true })
  })
  await dropBytes(page, "loop.gif", TINY_GIF, "image/gif")
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Only the first GIF frame was extracted",
  )
  await expect(page.getByTestId("job-result")).toContainText("cannot step through every GIF frame")
  const pngDownload = page.waitForEvent("download")
  await page
    .getByTestId("job-result")
    .locator('[data-block-kind="file"]')
    .first()
    .locator('a[download="frame-001.png"]')
    .click()
  const png = await downloadBytes(await pngDownload)
  expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
})

test("video to GIF turns the sample clip into an animated GIF", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/video-to-gif")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.webm")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Turned sample.webm into an animated GIF",
  )
  await expect(page.getByTestId("job-result")).toContainText("15 frames")
  await expect(page.getByTestId("job-result")).toContainText("320 × 180 px")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample.gif"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 6).toString()).toBe("GIF89a")
  expect(bytes.length).toBeGreaterThan(100)
})

test("video muter re-records the sample without sound", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/mute-video")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.webm")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId("job-result")).toContainText("Muted sample.webm")
  await expect(page.getByTestId("job-result")).toContainText("audio track was left out")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-muted.webm"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 4)).toEqual(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
})

test("video converter re-encodes the sample to WebM", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/video-converter")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.webm")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId("job-result")).toContainText("Converted sample.webm")
  await expect(page.getByTestId("job-result")).toContainText(
    "Re-encoded as WEBM with the browser's own encoder",
  )

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample.webm"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 4)).toEqual(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
})

test("video resizer re-encodes the sample at its target size", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/video-resize")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.webm")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId("job-result")).toContainText("Resized sample.webm")
  await expect(page.getByTestId("job-result")).toContainText("New frame size: 320 × 180 px")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-320x180.webm"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 4)).toEqual(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
})

const jobTextField = (page: Page, path: string) =>
  page.locator(`[data-field-path="${path}"]`).locator("textarea, input").first()

test("pdf to images renders the sample and downloads a page PNG", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/pdf-to-images")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 150_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Rendered 3 pages from sample.pdf at 150 DPI as PNG.",
  )
  await expect(page.getByTestId("job-result")).toContainText("sample-page-01.png")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-page-01.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  )
})

test("pdf to JPG renders the sample as JPEG pages", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/pdf-to-jpg")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 150_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Rendered 3 pages from sample.pdf at 150 DPI as JPEG.",
  )
  await expect(page.getByTestId("job-result")).toContainText("sample-page-01.jpg")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-page-01.jpg"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]))
})

test("pdf compare builds a summary report and downloads it", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/pdf-compare")
  await sample(page)
  await dropSecondPdf(page)

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 150_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Compared sample.pdf (3 pages) with second.pdf.",
  )
  await expect(page.getByTestId("job-result")).toContainText("Saved a summary report.")

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="comparison.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

test("pdf word counter counts the sample text layer on the main thread", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-word-counter")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("PDF Word Counter · sample.pdf")
  await expect(page.getByTestId("job-result")).toContainText("Pages: 3")
  await expect(page.getByTestId("job-result")).toContainText("Words:")
  await expect(page.getByTestId("job-result")).toContainText("Reading time:")
  expect(await workerStarts(page), "pdf text extraction stays on the main thread").toBe(0)
})

test("pdf font inspector reads the sample in a worker", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-fonts")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("PDF Font Inspector · sample.pdf")
  await expect(page.getByTestId("job-result")).toContainText("Helvetica")
  await expect(page.getByTestId("job-result")).toContainText("not embedded")
  expect(await workerStarts(page), "pdf inspection runs in a pooled worker").toBeGreaterThan(0)
})

test("pdf attachment extractor downloads a ZIP of the embedded files", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-attachments")
  await dropBytes(page, "bundle.pdf", ATTACHMENT_PDF, "application/pdf")
  await expect(page.getByTestId("job-file")).toContainText("Pages: 1")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "PDF Attachment Extractor · bundle.pdf",
  )
  await expect(page.getByTestId("job-result")).toContainText("Extracted 2 of 2 attachments.")
  expect(await workerStarts(page), "attachment extraction runs in a pooled worker").toBeGreaterThan(
    0,
  )

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  await expect(block).toContainText("bundle-attachments.zip")
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="bundle-attachments.zip"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 2).toString()).toBe("PK")
  expect([...zipEntryNames(bytes)].sort()).toEqual(["data/people.csv", "notes/readme.txt"])
})

test("hash generator hashes text in a pooled worker", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/hash-generate")
  await jobTextField(page, "text").fill("hello")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("SHA-256 · text · 5 bytes")
  await expect(page.getByTestId("job-result")).toContainText(
    "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
  )
  expect(await workerStarts(page), "hashing must run in a pooled worker").toBeGreaterThan(0)
})

test("encrypt and decrypt round-trips the sample PDF", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/encrypt-file")
  await dropBytes(page, "secret.pdf", SECOND_PDF, "application/pdf")
  await jobTextField(page, "passphrase").fill("correct horse")
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 90_000 })
  await expect(page.getByTestId("job-result")).toContainText("Locked secret.pdf → secret.pdf.enc")

  const encryptedDownload = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="secret.pdf.enc"]').click()
  const encrypted = await downloadBytes(await encryptedDownload)
  expect(encrypted.subarray(0, 7).toString()).toBe("LUTSIG1")

  await page.goto("/tools/decrypt-file")
  await dropBytes(page, "secret.pdf.enc", encrypted, "application/octet-stream")
  await jobTextField(page, "passphrase").fill("correct horse")
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 90_000 })
  await expect(page.getByTestId("job-result")).toContainText("Unlocked secret.pdf.enc → secret.pdf")
  const decryptedDownload = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="secret.pdf"]').click()
  const decrypted = await downloadBytes(await decryptedDownload)
  expect(decrypted.subarray(0, 5).toString()).toBe("%PDF-")
})

test("exif viewer reads the sample and exif remover writes a clean copy", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/exif-viewer")
  await sample(page)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("sample.png")
  await expect(page.getByTestId("job-result")).toContainText("PNG")

  await page.goto("/tools/exif-remover")
  await sample(page)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Cleaned sample.png → sample-clean.png",
  )
  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="sample-clean.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  )
})

test("image metadata reads the sample and reports dimensions", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-metadata")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("640 × 420")
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText('"file": "sample.png"')
  await expect(page.getByTestId("job-result")).toContainText('"width": 640')
  await expect(page.getByTestId("job-result")).toContainText("Dimensions")
})

test("remove metadata cleans the sample without re-encoding", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/remove-metadata")
  await sample(page)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Cleaned 1 of 1 files without re-encoding.",
  )
  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="sample-clean.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  )
})

test("qr scanner reads a generated test payload", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/qr-scanner")
  await jobTextField(page, "payload").fill("https://example.com/from-qr")
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Decoded text:")
  await expect(page.getByTestId("job-result")).toContainText("https://example.com/from-qr")
  await expect(page.getByTestId("job-result")).toContainText("generated test code")
})

test("svg to png rasterizes the default sample and downloads a PNG", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/svg-to-png")
  await expect(jobTextField(page, "text")).toHaveValue(/<svg[\s>]/u)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Rasterized pasted.svg → pasted@2x.png",
  )
  await expect(page.getByTestId("job-result")).toContainText("512 × 512 px")

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="pasted@2x.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  )
})

test("folder inspector maps two dropped folder paths on the main thread", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/folder-inspector")
  await dropRelativeFile(page, "notes.txt", "trip/notes.txt")
  await dropRelativeFile(page, "plan.txt", "trip/day2/plan.txt", "second file\n", 2)

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("Folder Map · trip")
  await expect(page.getByTestId("job-result")).toContainText("2 files · 2 folders")
  expect(await workerStarts(page), "folder paths need the main thread").toBe(0)
})

test("video editor crops the sample to a numeric box", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/video-crop")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.webm")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId("job-result")).toContainText("Cropped sample.webm")
  await expect(page.getByTestId("job-result")).toContainText("output is 160 × 90 px")

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="sample-cropped.webm"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 4)).toEqual(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
})

test("pattern generator paints a deterministic PNG with no input file", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pattern-generator")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Generated a 1200 × 800 geometric pattern at seed 7",
  )

  const block = page.getByTestId("job-result").locator('[data-block-kind="file"]').first()
  const downloadPromise = page.waitForEvent("download")
  await block.locator('a[download="pattern.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  )
})

test("the image captioner draws a caption band and downloads a PNG", async ({ page }) => {
  await page.goto("/tools/add-caption")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Size: 640 × 420")
  await jobTextField(page, "text").fill("Summer sale")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Added a caption to sample.png (640 × 420).",
  )
  await expect(page.getByTestId("job-result")).toContainText("captioned.png")
  await expect(page.getByTestId("job-result")).toContainText("Nothing was uploaded.")

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="captioned.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("the image combiner stitches two samples side by side", async ({ page }) => {
  await page.goto("/tools/image-combine")
  await sample(page)
  await dropSecondPng(page, "second.png")
  await expect(page.getByTestId("job-file")).toHaveCount(2)

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Combined 2 images side by side into 641 × 420 px.",
  )
  await expect(page.getByTestId("job-result")).toContainText("combined.png")

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="combined.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("the SSH key generator creates an OpenSSH pair with no input file", async ({ page }) => {
  await page.goto("/tools/ssh-key-generator")
  await expect(page.getByTestId("job-header-run")).toBeEnabled()
  await page.getByTestId("job-header-run").click()

  const result = page.getByTestId("job-result")
  await expect(result).toBeVisible({ timeout: 60_000 })
  await expect(result).toContainText("BEGIN OPENSSH PRIVATE KEY")
  await expect(result).toContainText("ssh-ed25519 ")
  await expect(result).toContainText("SHA256:")
  await expect(result).toContainText("The private key is not encrypted.")
  expect(await workerStarts(page), "key generation must run in a pooled worker").toBeGreaterThan(0)
})

test("the PDF inspector reports metadata and a stream-size breakdown", async ({ page }) => {
  await page.goto("/tools/pdf-inspector")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText('"name": "sample.pdf"')
  await expect(page.getByTestId("job-result")).toContainText('"count": 3')
  expect(await workerStarts(page), "inspection must run in a pooled worker").toBeGreaterThan(0)

  await page.goto("/tools/pdf-size-analyzer")
  await sample(page)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText("File size")
  await expect(page.getByTestId("job-result")).toContainText("Page content")
  await expect(page.getByTestId("job-result").locator('a[download="pdf-size.json"]')).toBeVisible()
})

test("Bates numbering stamps a sequence on every page", async ({ page }) => {
  await page.goto("/tools/pdf-bates")
  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("job-result")).toContainText(
    "Stamped 3 pages from sample.pdf with “BATES-000001” … “BATES-000003” at bottom right.",
  )
  expect(await workerStarts(page), "stamping must run in a pooled worker").toBeGreaterThan(0)

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-result").locator('a[download="bates.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

test("the video frame extractor downloads stills at the chosen interval", async ({ page }) => {
  await page.goto("/tools/video-frames")
  await sample(page)
  await page.getByRole("textbox", { name: "Interval" }).fill("0.2")
  await page.getByRole("textbox", { name: "Frames" }).fill("3")

  await page.getByTestId("job-header-run").click()
  const result = page.getByTestId("job-result")
  await expect(result).toBeVisible({ timeout: 90_000 })
  await expect(result).toContainText("Extracted")
  await expect(result.locator('a[download$=".png"]').first()).toBeVisible()

  const downloadPromise = page.waitForEvent("download")
  await result.locator('a[download$=".png"]').first().click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("the image filters preset applies a chosen effect", async ({ page }) => {
  await page.goto("/tools/image-filters")
  await sample(page)
  await page.getByRole("combobox", { name: "Effect" }).click()
  await page.getByRole("option", { name: "Grayscale", exact: true }).click()

  await page.getByTestId("job-header-run").click()
  const result = page.getByTestId("job-result")
  await expect(result).toBeVisible({ timeout: 60_000 })
  await expect(result).toContainText("Applied Grayscale")
  await expect(result).toContainText("sample-grayscale.png")

  const downloadPromise = page.waitForEvent("download")
  await result.locator('a[download="sample-grayscale.png"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
})

test("the PDF metadata remover keeps the PDF and downloads a clean copy", async ({ page }) => {
  await page.goto("/tools/pdf-remove-metadata")
  await sample(page)
  await page.getByTestId("job-header-run").click()
  const result = page.getByTestId("job-result")
  await expect(result).toBeVisible({ timeout: 60_000 })
  await expect(result).toContainText("no-metadata.pdf")
  await expect(result).toContainText("cleared")

  const downloadPromise = page.waitForEvent("download")
  await result.locator('a[download="no-metadata.pdf"]').click()
  const bytes = await downloadBytes(await downloadPromise)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
})

const zipStored = (entries: ReadonlyArray<readonly [string, Buffer]>): Buffer => {
  const locals: Array<Buffer> = []
  const centrals: Array<Buffer> = []
  let offset = 0
  for (const [name, data] of entries) {
    const nameBytes = Buffer.from(name)
    const checksum = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0x0021, 12)
    local.writeUInt32LE(checksum, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBytes.length, 26)
    local.writeUInt16LE(0, 28)
    locals.push(local, nameBytes, data)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0x0021, 14)
    central.writeUInt32LE(checksum, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBytes.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, nameBytes)
    offset += 30 + nameBytes.length + data.length
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, ...centrals, end])
}

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation"

const minimalDocx = (): Buffer =>
  zipStored([
    [
      "word/document.xml",
      Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Local handout</w:t></w:r></w:p><w:p><w:r><w:t>Everything stays in this tab.</w:t></w:r></w:p></w:body></w:document>',
      ),
    ],
  ])

const minimalPptx = (): Buffer =>
  zipStored([
    [
      "ppt/slides/slide1.xml",
      Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Opening slide</a:t></a:r></a:p><a:p><a:r><a:t>Second line</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
      ),
    ],
    [
      "ppt/slides/slide2.xml",
      Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Closing slide</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
      ),
    ],
  ])

test("the GIF maker turns two staged images into a local animation", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/gif-maker")
  await expect(page.getByTestId("job-empty")).toBeVisible()
  await sample(page)
  await dropSecondPng(page, "second.png")
  await page.getByTestId("job-header-run").click()

  const result = page.getByTestId("job-result")
  await expect(result).toContainText("animation.gif", { timeout: 60_000 })
  await expect(result).toContainText("GIF")
  await expect(result).toContainText("Frames")
  const block = result.locator('[data-block-kind="file"]').first()
  const download = page.waitForEvent("download")
  await block.getByRole("link", { name: "Download" }).click()
  const bytes = await downloadBytes(await download)
  expect(bytes.subarray(0, 6).toString("ascii")).toBe("GIF89a")
})

test("Word to PDF writes a local PDF text layout", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/docx-to-pdf")
  await expect(page.getByTestId("job-empty")).toBeVisible()
  await dropBytes(page, "handout.docx", minimalDocx(), DOCX_MIME)
  await expect(page.getByTestId("job-file")).toContainText("Word .docx")
  await page.getByTestId("job-header-run").click()

  const result = page.getByTestId("job-result")
  await expect(result).toContainText("document.pdf", { timeout: 60_000 })
  await expect(result).toContainText("This is a reading copy")
  const block = result.locator('[data-block-kind="file"]').first()
  const download = page.waitForEvent("download")
  await block.getByRole("link", { name: "Download" }).click()
  const bytes = await downloadBytes(await download)
  expect(bytes.subarray(0, 5).toString("ascii")).toBe("%PDF-")
})

test("PowerPoint to PDF writes one page per slide", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pptx-to-pdf")
  await dropBytes(page, "deck.pptx", minimalPptx(), PPTX_MIME)
  await expect(page.getByTestId("job-file")).toContainText("PowerPoint .pptx")
  await page.getByTestId("job-header-run").click()

  const result = page.getByTestId("job-result")
  await expect(result).toContainText("slides.pdf", { timeout: 60_000 })
  await expect(result).toContainText("2 slides")
  await expect(result).toContainText("2 PDF pages")
})
