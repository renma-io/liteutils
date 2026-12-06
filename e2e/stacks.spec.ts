import { readFile } from "node:fs/promises"
import { expect, test, type Download, type Page } from "@playwright/test"

type Scenario =
  | "six"
  | "twenty"
  | "many"
  | "corrupt"
  | "interrupted"
  | "paused"
  | "blocked"

const seed = async (page: Page, scenario: Scenario): Promise<string> => {
  await page.goto("/dev/stacks")
  await page.getByTestId(`seed-${scenario}`).click()
  await expect(page.getByTestId("seed-result")).toBeVisible()
  const id = (await page.getByTestId("seed-id").textContent())?.trim()
  expect(id).toBeTruthy()
  return id ?? ""
}

const openDetail = async (page: Page): Promise<void> => {
  await page.getByRole("button", { name: "Open detail" }).click()
  await expect(page).toHaveURL(/\/stacks\/[^/]+$/)
  await expect(page.getByTestId("stack-detail")).toBeVisible()
}

const openInbox = async (page: Page): Promise<void> => {
  await page.getByRole("button", { name: "Open inbox" }).click()
  await expect(page).toHaveURL(/\/stacks$/)
  await expect(page.getByTestId("stacks-inbox")).toBeVisible()
}

const rowStatus = (page: Page, status: string) =>
  page.locator(`[data-testid="stack-item-row"][data-status="${status}"]`)

/**
 * Playwright cannot drive the native save pickers. Removing both APIs
 * exercises the Blob fallback that every non-Chromium browser uses.
 */
const useBlobDownloads = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showSaveFilePicker", {
      configurable: true,
      value: undefined,
    })
    Object.defineProperty(window, "showDirectoryPicker", {
      configurable: true,
      value: undefined,
    })
  })
}

const zipEntryNames = (bytes: Uint8Array): ReadonlyArray<string> => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = -1
  for (
    let offset = bytes.byteLength - 22;
    offset >= Math.max(0, bytes.byteLength - 0xffff - 22);
    offset -= 1
  ) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      end = offset
      break
    }
  }
  if (end < 0) throw new Error("The download is not a ZIP archive.")
  const count = view.getUint16(end + 10, true)
  let offset = view.getUint32(end + 16, true)
  const decoder = new TextDecoder()
  const names: Array<string> = []
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error("The ZIP central directory is malformed.")
    }
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    names.push(decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength)))
    offset += 46 + nameLength + extraLength + commentLength
  }
  return names
}

const zipNamesOf = async (download: Download): Promise<ReadonlyArray<string>> => {
  const path = await download.path()
  if (path === null) throw new Error("The ZIP download has no local path.")
  return zipEntryNames(new Uint8Array(await readFile(path)))
}

const downloadZip = async (page: Page): Promise<ReadonlyArray<string>> => {
  const waiting = page.waitForEvent("download")
  await page.getByTestId("stack-download-all").click()
  await expect(page.getByTestId("stack-deliver-files")).toBeVisible()
  await expect(page.getByTestId("stack-deliver-desk")).toBeVisible()
  await expect(page.getByTestId("stack-deliver-folder")).toBeVisible()
  await page.getByTestId("stack-deliver-zip").click()
  return zipNamesOf(await waiting)
}

test("the empty inbox explains where stacks start and no tray is shown", async ({ page }) => {
  const response = await page.goto("/stacks")
  expect(response?.status()).toBe(200)
  await expect(page.getByTestId("stacks-inbox")).toBeVisible()
  await expect(page.locator("h1")).toHaveText("Stacks")
  await expect(page.getByText("No stacks yet")).toBeVisible()
  await expect(page.getByText(/Stage two or more files/)).toBeVisible()
  await expect(page.getByTestId("stack-tray")).toBeHidden()
})

test("a running stack survives navigation, follows the tray and finishes", async ({ page }) => {
  await seed(page, "many")
  await expect(page.getByTestId("stack-tray")).toBeVisible()
  await expect(page.getByTestId("stack-tray-pill")).toContainText("60 files")

  await page.getByRole("link", { name: "Home", exact: true }).click()
  await expect(page).toHaveURL("/")
  await expect(page.getByTestId("stack-tray")).toBeVisible()
  await expect(page.getByTestId("stack-tray-pill")).toContainText(/Compress Image · 60 files · \d+\/60/)
  await expect(page).toHaveTitle(/^\(\d+\/60\)/)

  await expect(page.getByTestId("stack-tray")).toContainText("Stack done: 60 files", {
    timeout: 120_000,
  })
  await page.getByTestId("stack-tray-pill").click()
  await expect(page.getByTestId("stack-tray-row")).toHaveCount(1)
  await page.getByTestId("stack-tray-open").click()
  await expect(page).toHaveURL(/\/stacks\/[^/]+$/)
  await expect(page.getByTestId("stack-detail")).toBeVisible()
  await expect(rowStatus(page, "done")).toHaveCount(60, { timeout: 120_000 })
})

test("reloading after a stack finishes keeps every output on the detail page", async ({
  page,
}) => {
  await useBlobDownloads(page)
  await seed(page, "six")
  await openDetail(page)
  await expect(page.getByTestId("stack-item-row")).toHaveCount(6)
  await expect(rowStatus(page, "done")).toHaveCount(6, { timeout: 60_000 })

  await page.reload()
  await expect(page.getByTestId("stack-detail")).toBeVisible()
  await expect(page.locator("h1")).toContainText("Compress Image · 6 files")
  await expect(page.getByTestId("stack-item-row")).toHaveCount(6)
  await expect(rowStatus(page, "done")).toHaveCount(6)
  await expect(page.getByTestId("stack-summary-size")).toContainText("→")
  await expect(page.getByTestId("stack-output-download").first()).toBeVisible()

  const names = await downloadZip(page)
  expect(names).toHaveLength(6)
  expect(names).toContain("sample-01-compressed.webp")
  expect(names.every((name) => name.endsWith("-compressed.webp"))).toBe(true)
})

test("reloading during a run interrupts the in-flight item and Retry resumes it", async ({
  page,
}) => {
  await seed(page, "interrupted")
  await openDetail(page)
  // The dev seed writes the running record straight to storage; its reload
  // is the restart that turns the item into `interrupted`.
  await page.reload()
  await expect(page.getByTestId("stack-detail")).toBeVisible()
  await expect(page.getByTestId("stack-item-row")).toHaveCount(6)
  await expect
    .poll(async () => rowStatus(page, "interrupted").count(), { timeout: 15_000 })
    .toBeGreaterThan(0)
  await expect(page.getByText("Interrupted").first()).toBeVisible()
  await expect(page.getByTestId("stack-retry-item").first()).toBeVisible()

  await page.getByTestId("stack-retry-failed").click()
  await expect(rowStatus(page, "done")).toHaveCount(6, { timeout: 120_000 })
  await expect(rowStatus(page, "interrupted")).toHaveCount(0)
})

test("a corrupt file fails alone, filters narrow the table, previews open and only it retries", async ({
  page,
}) => {
  await seed(page, "corrupt")
  await openDetail(page)
  await expect(page.getByTestId("stack-item-row")).toHaveCount(2)
  await expect(rowStatus(page, "failed")).toHaveCount(1, { timeout: 60_000 })
  await expect(rowStatus(page, "done")).toHaveCount(1)
  await expect(rowStatus(page, "failed")).toContainText(/broken-image|not|image/i)

  await page.getByTestId("stack-filter-failed").click()
  await expect(page.getByTestId("stack-item-row")).toHaveCount(1)
  await page.getByTestId("stack-filter-done").click()
  await expect(page.getByTestId("stack-item-row")).toHaveCount(1)
  await page.getByTestId("stack-output-preview").first().click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await expect(page.locator('[data-block-kind="file"]')).toBeVisible()
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)

  await page.getByTestId("stack-filter-all").click()
  await expect(page.getByTestId("stack-item-row")).toHaveCount(2)
  await page.getByTestId("stack-retry-item").click()
  await expect(page.getByTestId("stack-notice")).toContainText("Retrying that file")
  await expect(rowStatus(page, "failed")).toHaveCount(1, { timeout: 60_000 })
  await expect(rowStatus(page, "done")).toHaveCount(1)
})

test("Pause, Resume and Cancel are visible on the detail page", async ({ page }) => {
  await seed(page, "twenty")
  await openDetail(page)
  await expect(page.getByTestId("stack-pause")).toBeVisible()
  await page.getByTestId("stack-pause").click()
  await expect(page.getByTestId("stack-resume")).toBeVisible()
  await expect(page.locator("h1")).toContainText("Compress Image")
  await expect(page.getByTestId("stack-detail")).toContainText("Paused")

  await page.getByTestId("stack-resume").click()
  await expect(page.getByTestId("stack-pause")).toBeVisible()
  await page.getByTestId("stack-cancel").click()
  await expect(page.getByTestId("stack-detail")).toContainText("Cancelled")
  await expect
    .poll(async () => rowStatus(page, "cancelled").count(), { timeout: 15_000 })
    .toBeGreaterThan(0)
  await expect(rowStatus(page, "running")).toHaveCount(0)
})

test("the tray pauses, resumes and cancels a stack without leaving the page", async ({
  page,
}) => {
  await seed(page, "many")
  await page.getByRole("link", { name: "Home", exact: true }).click()
  await expect(page.getByTestId("stack-tray-pill")).toBeVisible()
  await page.getByTestId("stack-tray-pill").click()
  await expect(page.getByTestId("stack-tray-row")).toHaveCount(1)
  await page.getByTestId("stack-tray-pause").click()
  await expect(page.getByTestId("stack-tray-pause")).toContainText("Resume")
  await page.getByTestId("stack-tray-pause").click()
  await expect(page.getByTestId("stack-tray-pause")).toContainText("Pause")
  await page.getByTestId("stack-tray-cancel").click()
  await expect(page.getByTestId("stack-tray")).toContainText("Stack cancelled", {
    timeout: 30_000,
  })
})

test("a blocked fan-in offers Retry failed and Continue without them", async ({ page }) => {
  await seed(page, "blocked")
  await openDetail(page)
  await expect(page.getByTestId("stack-blocked")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("stack-blocked")).toContainText(/input failed/i)
  await expect(page.getByTestId("stack-retry-failed")).toBeVisible()
  await expect(page.getByTestId("stack-continue-without")).toBeVisible()

  await page.getByTestId("stack-continue-without").click()
  await expect(page.getByTestId("stack-combined-row")).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("stack-combined-row")).toContainText("Combined output")
})

test("a twenty-image stack keeps main-thread long tasks under 200 ms", async ({ page }) => {
  await page.addInitScript(() => {
    // oxlint-disable-next-line typescript/no-explicit-any -- browser test probe
    const probe = window as any
    probe.__stackLongTasks = []
    if (PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) probe.__stackLongTasks.push(entry.duration)
      }).observe({ entryTypes: ["longtask"] })
    }
  })
  await seed(page, "twenty")
  await expect(page.getByTestId("stack-tray")).toContainText("Stack done: 20 files", {
    timeout: 120_000,
  })
  // oxlint-disable-next-line typescript/no-explicit-any -- browser test probe
  const durations = (await page.evaluate(() => (window as any).__stackLongTasks as number[])) ?? []
  const total = durations.reduce((sum, duration) => sum + duration, 0)
  expect(total).toBeLessThan(200)
})

test("the inbox lists a finished stack with counts, totals, age and Open", async ({ page }) => {
  await seed(page, "six")
  await openInbox(page)
  await expect(page.getByTestId("stack-inbox-row")).toHaveCount(1)
  const row = page.getByTestId("stack-inbox-row").first()
  await expect(row).toContainText("Compress Image · 6 files")
  await expect(row).toContainText("Compress Image")
  await expect(row).toContainText("done")
  await expect(row).toContainText("→")
  await expect(row).toContainText(/just now|m ago/)
  await page.getByTestId("stack-inbox-open").click()
  await expect(page).toHaveURL(/\/stacks\/[^/]+$/)
  await expect(page.getByTestId("stack-detail")).toBeVisible()
})

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nXQAAAAASUVORK5CYII=",
  "base64",
)

const pngFile = (name: string) => ({ name, mimeType: "image/png", buffer: TINY_PNG })

const folderPayloads = [
  { name: "one.png", path: "photos/day-one/one.png", base64: TINY_PNG.toString("base64") },
  { name: "two.png", path: "photos/day-two/two.png", base64: TINY_PNG.toString("base64") },
]

test("a one-file job with a folder of files offers Run on many files and keeps their paths", async ({
  page,
}) => {
  await useBlobDownloads(page)
  await page.goto("/tools/image-compress")
  await expect(page.getByTestId("job-folder-input")).toHaveAttribute("webkitdirectory", "")

  await page.evaluate((payloads) => {
    const input = document.querySelector<HTMLInputElement>('[data-testid="job-folder-input"]')
    if (input === null) throw new Error("The folder input is missing.")
    const transfer = new DataTransfer()
    for (const payload of payloads) {
      const binary = atob(payload.base64)
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
      const file = new File([bytes], payload.name, { type: "image/png" })
      Object.defineProperty(file, "webkitRelativePath", { value: payload.path })
      transfer.items.add(file)
    }
    input.files = transfer.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  }, folderPayloads)

  await expect(page.getByTestId("job-file")).toHaveCount(2)
  await expect(page.getByTestId("job-run-many-prompt")).toContainText("Run on many files")
  await expect(page.getByTestId("job-header-run")).toContainText("Compress 2 images")

  await page.getByTestId("job-run-many").click()
  await expect(page).toHaveURL(/\/stacks\/[^/]+$/)
  await expect(page.getByTestId("stack-detail")).toBeVisible()
  await expect(page.locator("h1")).toContainText("Image Compressor · 2 files")
  await expect(page.getByTestId("stack-item-row")).toHaveCount(2)
  await expect(page.getByTestId("stack-item-row").first()).toContainText(
    "photos/day-one/one.png",
  )
  await expect(page.getByTestId("stack-item-row").nth(1)).toContainText("photos/day-two/two.png")
  await expect(rowStatus(page, "done")).toHaveCount(2, { timeout: 60_000 })

  const names = await downloadZip(page)
  expect(names.toSorted()).toEqual([
    "photos/day-one/one-compressed.webp",
    "photos/day-two/two-compressed.webp",
  ])
})

test("dropping several files on a one-file job offers the batch action", async ({ page }) => {
  await page.goto("/tools/image-compress")
  await page.locator('[data-testid="tool-workspace"]').evaluate(
    (target, payloads) => {
      const transfer = new DataTransfer()
      for (const payload of payloads) {
        const binary = atob(payload.base64)
        const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
        transfer.items.add(new File([bytes], payload.name, { type: "image/png" }))
      }
      target.dispatchEvent(
        new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
      )
    },
    folderPayloads,
  )

  await expect(page.getByTestId("job-file")).toHaveCount(2)
  await expect(page.getByTestId("job-run-many-prompt")).toContainText("background stack")
  await expect(page.getByTestId("job-run-many")).toHaveText("Run on many files")
  await expect(page.getByTestId("job-header-run")).toHaveAttribute("data-run-mode", "stack")
})

test("the header overflow runs picked files as a stack from a one-file job", async ({ page }) => {
  await page.goto("/tools/image-compress")
  await page.getByTestId("job-run-menu").click()

  const chooserPromise = page.waitForEvent("filechooser")
  await page.getByTestId("job-run-each").click()
  const chooser = await chooserPromise
  await chooser.setFiles([pngFile("header-one.png"), pngFile("header-two.png")])

  await expect(page).toHaveURL(/\/stacks\/[^/]+$/)
  await expect(page.getByTestId("stack-detail")).toBeVisible()
  await expect(page.locator("h1")).toContainText("Image Compressor · 2 files")
  await expect(page.getByTestId("stack-item-row")).toHaveCount(2)
  await expect(rowStatus(page, "done")).toHaveCount(2, { timeout: 60_000 })
})

test("Desk multi-select runs a tool on the selection as a stack", async ({ page }) => {
  await page.goto("/desk")
  await page.getByTestId("desk-file-input").setInputFiles([
    pngFile("desk-one.png"),
    pngFile("desk-two.png"),
  ])
  await expect(page.locator(".desk-card")).toHaveCount(2)

  await page.getByLabel("Select desk-one.png").check()
  await page.getByLabel("Select desk-two.png").check()
  await expect(page.getByTestId("desk-selection")).toContainText("2 files selected")

  await page.getByTestId("desk-run-tool").click()
  const palette = page.getByTestId("desk-run-palette")
  await expect(palette).toBeVisible()
  await expect(palette).toContainText("Compress 2 images")
  await page.getByTestId("desk-run-tool-image-compress").click()

  await expect(page).toHaveURL(/\/stacks\/[^/]+$/)
  await expect(page.getByTestId("stack-detail")).toBeVisible()
  await expect(page.locator("h1")).toContainText("Image Compressor · 2 files")
  await expect(page.getByTestId("stack-item-row")).toHaveCount(2)
  await expect(rowStatus(page, "done")).toHaveCount(2, { timeout: 60_000 })
})

test("the home drop suggests a batch action and creates a stack from several files", async ({
  page,
}) => {
  await page.goto("/")
  await page.getByTestId("home-drop").evaluate((target, payloads) => {
    const transfer = new DataTransfer()
    for (const payload of payloads) {
      const binary = atob(payload.base64)
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
      transfer.items.add(new File([bytes], payload.name, { type: "image/png" }))
    }
    target.dispatchEvent(
      new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
    )
  }, folderPayloads)

  await expect(page.getByTestId("home-drop")).toContainText("Run on many files · 2 files")
  const suggestion = page.locator('[data-home-suggestion="image-compress"]')
  await expect(suggestion).toBeVisible()
  await expect(suggestion).toContainText("Compress 2 images")
  await suggestion.click()

  await expect(page).toHaveURL(/\/stacks\/[^/]+$/)
  await expect(page.getByTestId("stack-detail")).toBeVisible()
  await expect(page.locator("h1")).toContainText("Image Compressor · 2 files")
  await expect(page.getByTestId("stack-item-row")).toHaveCount(2)
  await expect(rowStatus(page, "done")).toHaveCount(2, { timeout: 60_000 })
})
