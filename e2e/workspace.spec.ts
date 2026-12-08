import { expect, test } from "@playwright/test"

const png = (color: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="${color}"/></svg>`,
  )

test("the page organizer reorders pages, deletes one and exports a PDF", async ({ page }) => {
  await page.goto("/tools/pdf-organizer")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()

  const pages = page.getByTestId("workspace-page")
  await expect(pages).toHaveCount(3, { timeout: 60_000 })
  await expect(page.getByTestId("workspace-action-export")).toBeEnabled()
  await expect(pages.nth(0)).toHaveAttribute("data-page-number", "1")

  const handle = page.getByRole("button", { name: "Reorder page 2" })
  await handle.focus()
  await page.keyboard.press("Enter")
  await page.keyboard.press("ArrowUp")
  await page.keyboard.press("Enter")
  await expect(pages.nth(0)).toHaveAttribute("data-page-number", "2")
  await expect(pages.nth(1)).toHaveAttribute("data-page-number", "1")

  await page.getByRole("button", { name: "Remove page 3" }).click()
  await expect(pages).toHaveCount(2)

  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("Reordered 3 pages into 2 pages: 2, 1.", {
    timeout: 60_000,
  })
  await expect(result).toContainText("organized.pdf")
  await expect(result.getByRole("button", { name: "Save to Desk" })).toBeVisible()
  await expect(page.getByTestId("status-line")).toContainText("Exported 2 pages to organized.pdf")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("organized.pdf")
})

test("the image cropper changes ratio and exports a cropped PNG", async ({ page }) => {
  await page.goto("/tools/image-crop")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()

  await expect(page.getByTestId("workspace-image-preview")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("workspace-crop-box")).toBeVisible()
  await expect(page.getByTestId("workspace-action-export")).toBeEnabled()

  await page.getByTestId("workspace-ratio-16x9").click()
  await expect(page.getByTestId("workspace-ratio-16x9")).toHaveAttribute("aria-pressed", "true")
  const offset = page.getByTestId("workspace-offset-x")
  await offset.focus()
  await page.keyboard.press("Home")
  await expect(offset).toHaveValue("0")

  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText(
    "Cropped sample.png from 640×420 to 640×360 (16:9) at 0% / 50% offset.",
    { timeout: 60_000 },
  )
  await expect(result).toContainText("sample-crop-16x9.png")
  await expect(result.getByRole("button", { name: "Save to Desk" })).toBeVisible()
  await expect(page.getByTestId("status-line")).toContainText("Exported 640 × 360")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("sample-crop-16x9.png")
})

test("the voice recorder captures a take and downloads it", async ({ page }) => {
  await page.goto("/tools/voice-recorder")
  await expect(page.getByTestId("workspace-voice-recorder")).toBeVisible()
  await expect(page.getByTestId("workspace-empty")).toHaveCount(0)
  await expect(page.getByTestId("workspace-action-record")).toBeEnabled()

  await page.getByTestId("workspace-duration").fill("1")
  await page.getByTestId("workspace-record").click()

  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("Recorded 1.0 s from the microphone.", { timeout: 60_000 })
  await expect(result).toContainText("memo.")
  await expect(result).toContainText("Nothing was uploaded.")
  await expect(result.getByRole("button", { name: "Save to Desk" })).toBeVisible()
  await expect(page.getByTestId("status-line")).toContainText("Recorded 1.0 s · memo.")
  await expect(page.getByTestId("workspace-recording-preview")).toBeVisible()

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toMatch(/^memo\.(webm|m4a|ogg)$/)
})

test("the webcam photo tool captures a frame and downloads a still", async ({ page }) => {
  await page.context().grantPermissions(["camera"])
  await page.goto("/tools/webcam-photo")
  await expect(page.getByTestId("workspace-recorder")).toBeVisible()
  await expect(page.getByTestId("workspace-empty")).toHaveCount(0)
  await expect(page.getByTestId("workspace-action-start")).toBeEnabled()

  await page.getByTestId("workspace-action-start").click()
  await expect(page.getByTestId("status-line")).toContainText("Camera on", {
    timeout: 60_000,
  })
  await expect(page.getByTestId("workspace-recorder-preview")).toBeVisible()
  await page.getByTestId("workspace-action-stop").click()

  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("Took a", { timeout: 60_000 })
  await expect(result).toContainText("photo.png")
  await expect(result).toContainText("Nothing was uploaded.")
  await expect(result.getByRole("button", { name: "Save to Desk" })).toBeVisible()
  await expect(page.getByTestId("status-line")).toContainText("Saved photo.png")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("photo.png")
})

test("the video trimmer cuts a section and downloads the clip", async ({ page }) => {
  await page.goto("/tools/video-trim")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()

  await expect(page.getByTestId("workspace-video-preview")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("workspace-action-export")).toBeEnabled()
  await page.getByTestId("workspace-end").fill("1")

  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("Trimmed sample.webm", { timeout: 90_000 })
  await expect(result).toContainText("Kept 0:00.0 → 0:01.0 (1.0 s).")
  await expect(result).toContainText("sample-trim.webm")
  await expect(result.getByRole("button", { name: "Save to Desk" })).toBeVisible()
  await expect(page.getByTestId("status-line")).toContainText("Trimmed to sample-trim.webm")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("sample-trim.webm")
})

test("the audio trimmer cuts a section and downloads a WAV", async ({ page }) => {
  await page.goto("/tools/audio-trimmer")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()

  await expect(page.getByTestId("workspace-waveform")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("workspace-action-export")).toBeEnabled()
  await page.getByTestId("workspace-start").fill("0.5")
  await page.getByTestId("workspace-end").fill("1.5")

  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("Trimmed sample.wav", { timeout: 60_000 })
  await expect(result).toContainText("Range: 0:00.5 – 0:01.5 (1.0 s)")
  await expect(result).toContainText("Output: sample-trim.wav")
  await expect(result.getByRole("button", { name: "Save to Desk" })).toBeVisible()
  await expect(page.getByTestId("status-line")).toContainText("Trimmed to sample-trim.wav")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("sample-trim.wav")
})

test("the screenshot studio frames an image with a caption", async ({ page }) => {
  await page.goto("/tools/screenshot-studio")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()

  await expect(page.getByTestId("workspace-frame-preview")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("workspace-action-export")).toBeEnabled()
  await page.getByTestId("workspace-caption").fill("Hello")

  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText(
    "Framed sample.png at 688×543 with 24px padding and the caption “Hello” and a soft shadow.",
    { timeout: 60_000 },
  )
  await expect(result).toContainText("sample-framed.png")
  await expect(result.getByRole("button", { name: "Save to Desk" })).toBeVisible()
  await expect(page.getByTestId("status-line")).toContainText("Framed to sample-framed.png")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("sample-framed.png")
})

test("the browser mockup exports a framed screenshot", async ({ page }) => {
  await page.goto("/tools/browser-mockup")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()

  await expect(page.getByTestId("workspace-frame-preview")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("workspace-action-export")).toBeEnabled()
  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("in a browser frame", { timeout: 60_000 })
  await expect(result).toContainText("sample-framed.png")
  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("sample-framed.png")
})

test("the PDF signer places a typed signature on a page", async ({ page }) => {
  await page.goto("/tools/pdf-sign")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()

  await expect(page.getByTestId("workspace-page-preview")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("workspace-action-export")).toBeEnabled()
  await page.getByTestId("workspace-position-bottom-left").click()
  await expect(page.getByTestId("workspace-position-bottom-left")).toHaveAttribute(
    "aria-pressed",
    "true",
  )

  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("Signed page 2 of 3 at bottom left with “Ada Lovelace”.", {
    timeout: 60_000,
  })
  await expect(result).toContainText(
    "This is a visual signature, not a cryptographic certificate signature.",
  )
  await expect(result).toContainText("signed.pdf")
  await expect(result.getByRole("button", { name: "Save to Desk" })).toBeVisible()
  await expect(page.getByTestId("status-line")).toContainText("Signed page 2 to signed.pdf")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("signed.pdf")
})

test("the PDF redactor finds text, burns it out and flattens the page", async ({ page }) => {
  await page.goto("/tools/pdf-redact")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()

  await expect(page.getByTestId("workspace-action-export")).toBeEnabled({ timeout: 60_000 })
  await page.getByTestId("workspace-action-scan").click()
  await expect(page.getByTestId("status-line")).toContainText("1 match on page 1")

  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText(
    "Redacted 1 match for “Account number” on page 1 of sample.pdf.",
    { timeout: 90_000 },
  )
  await expect(result).toContainText(
    "Flattened 1 page so the hidden text is gone; 2 pages kept their selectable text.",
  )
  await expect(result).toContainText("redacted.pdf")
  await expect(result.getByRole("button", { name: "Save to Desk" })).toBeVisible()
  await expect(page.getByTestId("status-line")).toContainText("Redacted to redacted.pdf")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("redacted.pdf")
})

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
  await expect(page.getByTestId("job-empty")).toBeVisible()
  await page.getByTestId("job-desk-stage").click()
  await expect(page.getByTestId("job-file")).toContainText("shelf-paper.svg")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 60_000 })
  await page.getByTestId("job-save-desk").click()
  await expect(page.getByTestId("job-desk-note")).toContainText("Saved 1 file to the Desk")

  await page.goto("/desk")
  await expect(page.locator(".desk-card")).toHaveCount(2)
  await expect(page.locator(".desk-list")).toContainText("shelf-paper-compressed")
})

test("a queue stack runs six images and downloads one ZIP", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showSaveFilePicker", {
      configurable: true,
      value: undefined,
    })
  })
  await page.goto("/dev/stacks")
  await page.getByTestId("seed-six").click()
  await expect(page.getByTestId("seed-result")).toBeVisible()
  await page.getByRole("button", { name: "Open detail" }).click()
  await expect(page).toHaveURL(/\/stacks\/[^/]+$/)
  await expect(page.getByTestId("stack-item-row")).toHaveCount(6, { timeout: 60_000 })
  await expect(page.locator('[data-status="done"]')).toHaveCount(6, { timeout: 60_000 })

  const download = page.waitForEvent("download")
  await page.getByTestId("stack-download-all").click()
  await page.getByTestId("stack-deliver-zip").click()
  expect((await download).suggestedFilename()).toMatch(/\.zip$/)
})

test("a three-step recipe runs, saves, and survives a reload", async ({ page }) => {
  await page.goto("/recipes")
  await expect(page.locator('[data-recipes-ready="true"]')).toBeVisible()
  await page.getByTestId("recipe-card-link").filter({ hasText: "Title workshop" }).click()
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()

  await page.getByTestId("recipe-run-text").fill("hello local world")
  await page.getByTestId("recipe-run-button").click()
  const output = page.getByTestId("recipe-run-output")
  await expect(output).toBeVisible({ timeout: 60_000 })
  await expect(output).toContainText(/Words\s*1/)
  await expect(output).toContainText("17 characters")

  await page.goto("/recipes/new")
  await expect(page.locator('[data-recipe-editor-ready="true"]')).toBeVisible()
  await page.getByTestId("recipe-name").fill("My test chain")
  await page.getByTestId("add-step").click()
  await page.getByTestId("step-palette-search").fill("JSON Formatter")
  await page.getByTestId("palette-tool-json-formatter").click()
  await page.getByTestId("save-recipe").click()
  await expect(page.getByTestId("recipe-editor-notice")).toContainText("Saved")

  await page.goto("/recipes")
  const saved = page.getByTestId("recipe-card-link").filter({ hasText: "My test chain" })
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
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
  await expect(page.locator('[data-recipes-ready="true"]')).toBeVisible()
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
    await expect(page.locator('[data-recipes-ready="true"]')).toBeVisible()
    await page.getByTestId("recipe-card-link").filter({ hasText: "Title workshop" }).click()
    await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
    await page.getByTestId("recipe-run-text").fill("Offline recipe still works")
    await page.getByTestId("recipe-run-button").click()
    await expect(page.getByTestId("recipe-run-output")).toContainText(/Words\s*1/, {
      timeout: 60_000,
    })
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
    await page.locator('[data-field-path="text"] textarea').fill("a")
    await expect(page.locator("[data-compute-result]")).toContainText("Words: 1", {
      timeout: 30_000,
    })
  } finally {
    await context.setOffline(false)
  }
})

test("the countdown timer runs down and reports that time is up", async ({ page }) => {
  await page.goto("/tools/timer")
  await expect(page.getByTestId("workspace-timer")).toBeVisible()
  await page.getByTestId("workspace-timer-duration").fill("2")
  await expect(page.getByTestId("workspace-timer-display")).toHaveText("00:02")

  await page.getByTestId("workspace-timer-toggle").click()
  await expect(page.getByTestId("workspace-timer-display")).toHaveText("00:00", {
    timeout: 8_000,
  })
  await expect(page.getByTestId("status-line")).toContainText("Time is up")
})

test("the audio fade preset ramps the edges and downloads a WAV", async ({ page }) => {
  await page.goto("/tools/audio-fade")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()
  await expect(page.getByTestId("workspace-waveform")).toBeVisible({ timeout: 60_000 })

  await page.getByTestId("workspace-fade-in").fill("0.2")
  await page.getByTestId("workspace-fade-out").fill("0.2")
  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("Faded sample.wav", { timeout: 60_000 })
  await expect(result).toContainText("Fade in / out0.2 s / 0.2 s")
  await expect(result).toContainText("sample-fade.wav")
  await expect(page.getByTestId("status-line")).toContainText("Faded to sample-fade.wav")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("sample-fade.wav")
})

test("the photo editor rotates and adjusts a photo before exporting", async ({ page }) => {
  await page.goto("/tools/photo-editor")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()
  await expect(page.getByTestId("workspace-image-preview")).toBeVisible({ timeout: 60_000 })

  await page.getByTestId("workspace-rotate").fill("90")
  const contrast = page.getByTestId("workspace-contrast")
  await contrast.focus()
  await page.keyboard.press("End")
  await page.getByTestId("workspace-action-export").click()

  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("Edited sample.png", { timeout: 60_000 })
  await expect(result).toContainText("rotated 90°")
  await expect(result).toContainText("sample-edit.png")
  await expect(page.getByTestId("status-line")).toContainText("Exported")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe("sample-edit.png")
})

const downloadBytesOf = async (download: import("@playwright/test").Download): Promise<Buffer> => {
  const stream = await download.createReadStream()
  if (stream === null) throw new Error("The download did not expose a stream.")
  const chunks: Array<Buffer> = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}

test("the PDF viewer pages through a local document and exports a screenshot", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/pdf-viewer")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()

  const preview = page.getByTestId("workspace-pdf-preview")
  await expect(preview.getByRole("img")).toBeVisible({ timeout: 60_000 })
  await expect(preview.getByRole("img")).toHaveAttribute("alt", /Page 1 of \d+/)

  await page.getByTestId("workspace-page-next").click()
  await expect(preview.getByRole("img")).toHaveAttribute("alt", /Page 2 of \d+/, {
    timeout: 60_000,
  })
  await page.getByTestId("workspace-page-prev").click()
  await expect(preview.getByRole("img")).toHaveAttribute("alt", /Page 1 of \d+/, {
    timeout: 60_000,
  })

  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("page.png", { timeout: 60_000 })
  await expect(result).toContainText("PNG")
  await expect(page.getByTestId("status-line")).toContainText("Exported page.png")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  const bytes = await downloadBytesOf(await download)
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
})

test("the redaction workspace adds a region and exports a PNG", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-redact")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()

  await expect(page.getByTestId("workspace-redact-preview")).toBeVisible({ timeout: 60_000 })
  await page.getByTestId("workspace-draft-width").focus()
  await page.keyboard.press("ArrowRight")
  await page.getByTestId("workspace-add-region").click()
  await expect(page.getByTestId("workspace-redact-region")).toHaveCount(1)

  await page.getByTestId("workspace-action-export").click()
  const result = page.getByTestId("workspace-result")
  await expect(result).toContainText("redacted.png", { timeout: 60_000 })
  await expect(result).toContainText("PNG")
  await expect(page.getByTestId("status-line")).toContainText("Exported 1 region to redacted.png")

  const download = page.waitForEvent("download")
  await result.getByRole("link", { name: "Download" }).click()
  const bytes = await downloadBytesOf(await download)
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
})

test("the pixelate preset locks its effect and keeps the region list", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/image-pixelate")
  await expect(page.getByTestId("workspace-empty")).toBeVisible()
  await page.getByTestId("workspace-sample").click()
  await expect(page.getByTestId("workspace-redact-preview")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("workspace-tool-blur")).toHaveCount(0)
  await page.getByTestId("workspace-add-region").click()
  await expect(page.getByTestId("workspace-redact-region")).toHaveCount(1)
  await page.getByTestId("workspace-remove-region-0").click()
  await expect(page.getByTestId("workspace-redact-region")).toHaveCount(0)
  await page.getByTestId("workspace-add-region").click()
  await page.getByTestId("workspace-action-export").click()
  await expect(page.getByTestId("workspace-result")).toContainText("pixelated.png", {
    timeout: 60_000,
  })
})
