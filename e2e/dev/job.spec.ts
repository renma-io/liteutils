import { expect, test, type Page } from "@playwright/test"

test.use({ serviceWorkers: "block" })

const collectErrors = (page: Page): Array<string> => {
  const errors: Array<string> = []
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`)
  })
  page.on("pageerror", (error) => {
    errors.push(`pageerror: ${error.message}`)
  })
  return errors
}

const sample = async (page: Page): Promise<void> => {
  await page.getByTestId("job-sample").click()
  await expect(page.getByTestId("job-files")).toBeVisible()
  await expect(page.getByTestId("job-file")).toHaveCount(1)
}

/**
 * The dev page is server-rendered, so its markup exists before the client
 * attaches event listeners. A synthetic drop before that point is lost.
 * Wait until the hydrated app has the delegated drop listener on an ancestor
 * of the workspace instead of assuming `load` means interactive.
 */
const waitForDropListener = async (page: Page): Promise<void> => {
  const session = await page.context().newCDPSession(page)
  try {
    await expect
      .poll(
        async () => {
          const evaluated = await session.send("Runtime.evaluate", {
            expression: `(() => {
              let node = document.querySelector('[data-testid="tool-workspace"]')
              while (node !== null) {
                if (getEventListeners(node).drop !== undefined) return true
                node = node.parentElement
              }
              return false
            })()`,
            includeCommandLineAPI: true,
            returnByValue: true,
          })
          return Reflect.get(evaluated.result, "value") === true
        },
        { timeout: 15_000 },
      )
      .toBe(true)
  } finally {
    await session.detach()
  }
}

const dropFiles = async (
  page: Page,
  files: ReadonlyArray<{ readonly name: string; readonly body: string }>,
): Promise<void> => {
  await waitForDropListener(page)
  const dataTransfer = await page.evaluateHandle((payload) => {
    const transfer = new DataTransfer()
    for (const item of payload) {
      transfer.items.add(new File([item.body], item.name, { type: "application/pdf" }))
    }
    return transfer
  }, files)
  await page.getByTestId("tool-workspace").dispatchEvent("drop", { dataTransfer })
}

const fileNames = (page: Page): Promise<ReadonlyArray<string | null>> =>
  page
    .locator('[data-testid="job-file"]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-file-name")))

const tabTo = async (page: Page, locator: ReturnType<Page["locator"]>): Promise<void> => {
  for (let count = 0; count < 500; count += 1) {
    if (
      await locator.evaluate((element) => element === document.activeElement).catch(() => false)
    ) {
      return
    }
    await page.keyboard.press("Tab")
  }
  throw new Error("The target control was not reached with the Tab key.")
}

test("a sample job runs, downloads a ZIP, saves to the Desk and starts over", async ({ page }) => {
  const errors = collectErrors(page)

  await page.goto("/dev/job")
  await expect(page.locator("h1")).toHaveText("Fixture Merge")
  await expect(page.getByTestId("job-empty")).toContainText("Drop PDFs to merge")
  await expect(page.getByTestId("job-empty")).toContainText("Accepts .pdf")
  await expect(page.getByTestId("job-header-run")).toBeDisabled()

  await sample(page)
  await expect(page.getByTestId("job-file")).toContainText("sample.pdf")
  await expect(page.getByTestId("job-file")).toContainText("Pages: 3")
  await expect(page.getByTestId("status-line")).toContainText("1 file · 3 pages")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-result")).toContainText("Merged 1 PDF.")
  await expect(page.getByTestId("job-result")).toContainText("fixture-merged.pdf")
  await expect(page.getByTestId("job-result")).toContainText("summary.txt")
  await expect(page.getByTestId("job-download-zip")).toBeVisible()

  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("job-download-zip").click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe("fixture-merged.zip")
  const stream = await download.createReadStream()
  const chunks: Array<Buffer> = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  const archive = Buffer.concat(chunks)
  expect(archive.subarray(0, 2).toString()).toBe("PK")
  expect(archive.length).toBeGreaterThan(100)

  await page.getByTestId("job-save-desk").click()
  await expect(page.getByTestId("job-desk-note")).toContainText("Saved 2 files to the Desk.")

  await page.getByTestId("job-start-over").click()
  await expect(page.getByTestId("job-empty")).toBeVisible()
  await expect(page.getByTestId("job-result")).toHaveCount(0)
  await expect(page.getByTestId("job-file")).toHaveCount(0)

  expect(errors).toEqual([])
})

test("dropped files inspect, reorder and remove without staging in the shell", async ({ page }) => {
  const errors = collectErrors(page)

  await page.goto("/dev/job")
  await dropFiles(page, [
    { name: "alpha.pdf", body: "not really a PDF" },
    { name: "beta.pdf", body: "still not a PDF" },
  ])

  await expect(page.getByTestId("job-file")).toHaveCount(2)
  expect(await fileNames(page)).toEqual(["alpha.pdf", "beta.pdf"])
  await expect(page.getByTestId("job-file").first()).toContainText("Pages: unreadable")

  const handle = page.getByRole("button", { name: "Reorder beta.pdf" })
  await tabTo(page, handle)
  await page.keyboard.press("Enter")
  await page.keyboard.press("ArrowUp")
  await page.keyboard.press("Enter")
  await expect(page.locator('[role="status"]', { hasText: "position 1 of 2" })).toBeAttached()
  expect(await fileNames(page)).toEqual(["beta.pdf", "alpha.pdf"])

  await page.getByRole("button", { name: "Remove alpha.pdf" }).click()
  await expect(page.getByTestId("job-file")).toHaveCount(1)
  expect(await fileNames(page)).toEqual(["beta.pdf"])

  expect(errors).toEqual([])
})

test("a live job re-runs after a field change", async ({ page }) => {
  const errors = collectErrors(page)

  await page.goto("/dev/job")
  await sample(page)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText("fixture-merged.pdf", {
    timeout: 30_000,
  })

  await page.getByRole("textbox", { name: "Output name" }).fill("live-rename.pdf")
  await expect(page.getByTestId("job-result")).toContainText("live-rename.pdf", {
    timeout: 30_000,
  })
  await expect(page.getByTestId("job-file")).toContainText("sample.pdf")

  expect(errors).toEqual([])
})

test("a running job can be cancelled and keeps its files", async ({ page }) => {
  const errors = collectErrors(page)

  await page.goto("/dev/job")
  await sample(page)

  // Changing a live job's field starts the run; cancel that run rather than
  // racing a second click against the debounce.
  await page.getByRole("button", { name: "Stay busy" }).click()
  await expect(page.getByTestId("job-progress")).toBeVisible()
  await expect(page.getByTestId("job-progress")).toContainText("Reading PDFs")
  await page.getByTestId("job-cancel").click()

  await expect(page.getByTestId("job-cancelled")).toBeVisible()
  await expect(page.getByTestId("job-cancelled")).toContainText("still here")
  await expect(page.getByTestId("job-file")).toContainText("sample.pdf")
  await expect(page.getByTestId("job-result")).toHaveCount(0)

  expect(errors).toEqual([])
})

test("a failed job keeps the input and Retry succeeds", async ({ page }) => {
  const errors = collectErrors(page)

  await page.goto("/dev/job")
  await sample(page)

  // The live run on the mode change fails once; Retry then reruns the same
  // staged input and options.
  await page.getByRole("button", { name: "Fail once" }).click()
  await expect(page.getByTestId("job-failure")).toBeVisible()
  await expect(page.getByTestId("job-failure")).toContainText("failed on purpose")
  await expect(page.getByTestId("job-file")).toContainText("sample.pdf")

  await page.getByTestId("job-retry").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId("job-failure")).toHaveCount(0)

  expect(errors).toEqual([])
})

test("the phone layout keeps choose files, options and the primary action reachable", async ({
  page,
}) => {
  const errors = collectErrors(page)
  await page.setViewportSize({ width: 390, height: 844 })

  await page.goto("/dev/job")
  await expect(page.getByTestId("job-choose-files")).toBeVisible()

  await sample(page)
  await expect(page.getByTestId("job-mobile-bar")).toBeVisible()
  await expect(page.getByTestId("job-mobile-run")).toBeVisible()
  await page.getByTestId("job-options-toggle").click()
  await expect(page.getByTestId("job-options")).toBeVisible()
  await expect(page.getByRole("button", { name: "Stay busy" })).toBeVisible()
  await page.getByRole("button", { name: "Close options" }).click()
  await expect(page.getByTestId("job-options")).toBeHidden()

  expect(errors).toEqual([])
})
