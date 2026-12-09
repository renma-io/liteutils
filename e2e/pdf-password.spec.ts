import { expect, test, type Download, type Page } from "@playwright/test"
import { getDocument } from "../packages/tools/node_modules/pdfjs-dist/legacy/build/pdf.mjs"

test.use({ serviceWorkers: "block" })

const samplePassword = "user-password"
const ownerPassword = "owner-password"

const downloadBytes = async (download: Download): Promise<Buffer> => {
  const stream = await download.createReadStream()
  if (stream === null) throw new Error("The download did not expose a stream.")
  const chunks: Array<Buffer> = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}

const dropBytes = async (page: Page, name: string, bytes: Buffer, expected = 1): Promise<void> => {
  await page.locator('[data-testid="tool-workspace"]').evaluate(
    (target, payload) => {
      const binary = atob(payload.base64)
      const data = Uint8Array.from(binary, (character) => character.charCodeAt(0))
      const transfer = new DataTransfer()
      transfer.items.add(new File([data], payload.name, { type: "application/pdf" }))
      target.dispatchEvent(
        new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
      )
    },
    { name, base64: bytes.toString("base64") },
  )
  await expect(page.getByTestId("job-file")).toHaveCount(expected)
}

const dropManyOn = async (
  page: Page,
  testId: string,
  files: ReadonlyArray<{ readonly name: string; readonly bytes: Buffer }>,
): Promise<void> => {
  await page.locator(`[data-testid="${testId}"]`).evaluate(
    (target, payload) => {
      const transfer = new DataTransfer()
      for (const file of payload) {
        const binary = atob(file.base64)
        const data = Uint8Array.from(binary, (character) => character.charCodeAt(0))
        transfer.items.add(new File([data], file.name, { type: "application/pdf" }))
      }
      target.dispatchEvent(
        new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
      )
    },
    files.map((file) => ({ name: file.name, base64: file.bytes.toString("base64") })),
  )
}

const field = (page: Page, path: string) => page.locator(`[data-field-path="${path}"] input`)

const downloadFirstFile = async (page: Page): Promise<{ name: string; bytes: Buffer }> => {
  const link = page
    .getByTestId("job-result")
    .locator('[data-block-kind="file"] a[download]')
    .first()
  const name = (await link.getAttribute("download")) ?? ""
  const [download] = await Promise.all([page.waitForEvent("download"), link.click()])
  return { name, bytes: await downloadBytes(download) }
}

const pdfText = async (bytes: Buffer, password?: string): Promise<string> => {
  const task = getDocument({
    data: new Uint8Array(bytes),
    ...(password === undefined ? {} : { password }),
    useSystemFonts: true,
    disableFontFace: true,
  })
  try {
    const document = await task.promise
    let text = ""
    for (let index = 1; index <= document.numPages; index += 1) {
      const page = await document.getPage(index)
      const content = await page.getTextContent()
      text += content.items.flatMap((item) => ("str" in item ? [item.str] : [])).join(" ")
    }
    return text
  } finally {
    await task.destroy()
  }
}

const protectSample = async (page: Page): Promise<Buffer> => {
  await page.goto("/tools/pdf-protect")
  await page.getByTestId("job-sample").click()
  await expect(page.getByTestId("job-file")).toHaveCount(1)
  await field(page, "userPassword").fill(samplePassword)
  await field(page, "ownerPassword").fill(ownerPassword)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText("Protected sample.pdf", {
    timeout: 60_000,
  })
  const { bytes } = await downloadFirstFile(page)
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
  return bytes
}

test("pdf protect runs under the wasm CSP, keeps the password out of URL and storage, and asks for confirmation boundaries", async ({
  page,
}) => {
  test.setTimeout(180_000)
  const requests: Array<string> = []
  const consoleLines: Array<string> = []
  page.on("request", (request) => requests.push(request.url()))
  page.on("console", (message) => consoleLines.push(message.text()))
  await page.goto("/tools/pdf-protect")
  await page.evaluate(() => {
    const seen: Array<string> = []
    Reflect.set(window, "__liteutilsCspViolations", seen)
    document.addEventListener("securitypolicyviolation", (event) =>
      seen.push(`${event.violatedDirective} ${event.blockedURI}`),
    )
  })

  const policy = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute("content")
  expect(policy).toContain("connect-src 'self'")
  expect(policy).toContain("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'")
  expect(policy).not.toContain("'unsafe-eval'")
  expect(policy).not.toContain("https:")

  await page.getByTestId("job-sample").click()
  await field(page, "userPassword").fill(samplePassword)
  await field(page, "ownerPassword").fill(ownerPassword)
  expect(await field(page, "userPassword").getAttribute("type")).toBe("password")
  expect(await field(page, "ownerPassword").getAttribute("type")).toBe("password")

  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText("Protected sample.pdf", {
    timeout: 60_000,
  })
  await expect(page.getByTestId("job-result")).toContainText("Keep the owner password safe")

  const origin = new URL(page.url()).origin
  const external = requests.filter((url) => url.startsWith("http") && !url.startsWith(origin))
  expect(external, `external requests: ${external.join(", ")}`).toEqual([])
  expect(requests.some((url) => url.includes("/assets/qpdf-core-") && url.endsWith(".wasm"))).toBe(
    true,
  )
  expect(await page.evaluate(() => Reflect.get(window, "__liteutilsCspViolations"))).toEqual([])

  const storage = await page.evaluate(() => {
    const dump = (storage: Storage) =>
      Object.fromEntries(Object.keys(storage).map((key) => [key, storage.getItem(key)]))
    return JSON.stringify({
      url: location.href,
      local: dump(localStorage),
      session: dump(sessionStorage),
    })
  })
  expect(storage).not.toContain(samplePassword)
  expect(storage).not.toContain(ownerPassword)
  expect(consoleLines.join("\n")).not.toContain(samplePassword)
  expect(consoleLines.join("\n")).not.toContain(ownerPassword)

  const { bytes } = await downloadFirstFile(page)
  await expect(pdfText(bytes)).rejects.toBeTruthy()
  expect(await pdfText(bytes, samplePassword)).toContain("Liteutils sample invoice")

  // 128 bytes is the boundary that QPDF would silently truncate.
  await page.goto("/tools/pdf-protect")
  await page.getByTestId("job-sample").click()
  await field(page, "userPassword").fill("x".repeat(128))
  await field(page, "ownerPassword").fill(ownerPassword)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText("127 bytes", { timeout: 20_000 })
  await expect(page.getByTestId("job-result")).toContainText("Check the user password")
})

test("pdf-password keeps secrets out of recipes and stacks while unlocking several files", async ({
  page,
}) => {
  test.setTimeout(240_000)
  const protectedBytes = await protectSample(page)

  await page.goto("/tools/pdf-unlock")
  await expect(page.getByTestId("chain-save-recipe")).toHaveCount(0)
  // A chain:false job cannot stack, so the background-stack menu is hidden.
  await expect(page.getByTestId("job-run-menu")).toHaveCount(0)

  await dropBytes(page, "jan-statement.pdf", protectedBytes)
  await dropBytes(page, "feb-statement.pdf", protectedBytes, 2)
  await field(page, "password").fill(samplePassword)
  await expect(field(page, "password")).toHaveValue(samplePassword)
  await field(page, "confirmPassword").fill(samplePassword)
  await expect(field(page, "password")).toHaveValue(samplePassword)
  await expect(field(page, "confirmPassword")).toHaveValue(samplePassword)
  await page.getByTestId("job-header-run").click()

  await expect(page.getByTestId("job-result")).toContainText("Unlocked 2 of 2 PDFs", {
    timeout: 120_000,
  })
  await expect(page.getByTestId("job-download-zip")).toBeVisible()
  await expect(page.getByTestId("job-result")).not.toContainText(samplePassword)
  await expect(page).toHaveURL(/\/tools\/pdf-unlock$/)

  const { bytes } = await downloadFirstFile(page)
  expect(await pdfText(bytes)).toContain("Liteutils sample invoice")
})

test("home drop opens a non-chainable tool with every file staged", async ({ page }) => {
  test.setTimeout(240_000)
  const protectedBytes = await protectSample(page)

  await page.goto("/")
  await dropManyOn(page, "home-drop", [
    { name: "jan-statement.pdf", bytes: protectedBytes },
    { name: "feb-statement.pdf", bytes: protectedBytes },
  ])
  // Protect and Unlock share the same chain:false implementation. Either
  // suggestion must open its tool page instead of creating a stack.
  const suggestion = page
    .locator('[data-home-suggestion="pdf-protect"], [data-home-suggestion="pdf-unlock"]')
    .first()
  await expect(suggestion).toBeVisible()
  await suggestion.click()

  await expect(page).toHaveURL(/\/tools\/(pdf-protect|pdf-unlock)$/)
  await expect(page.getByTestId("job-file")).toHaveCount(2)
})

test("pdf unlock removes encryption when the user or owner password is supplied", async ({
  page,
}) => {
  test.setTimeout(180_000)
  const protectedBytes = await protectSample(page)

  await page.goto("/tools/pdf-unlock")
  await dropBytes(page, "sample-protected.pdf", protectedBytes)

  // A wrong password is a field-aware error, not a silent failure.
  await field(page, "password").fill("wrong-password")
  await field(page, "confirmPassword").fill("wrong-password")
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText("did not open", { timeout: 60_000 })

  await field(page, "password").fill(ownerPassword)
  await field(page, "confirmPassword").fill(ownerPassword)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText("Removed the password", {
    timeout: 60_000,
  })
  await expect(page.getByTestId("job-result")).toContainText("Digital signatures are invalidated")
  const { bytes } = await downloadFirstFile(page)
  expect(await pdfText(bytes)).toContain("Liteutils sample invoice")
})

test("pdf change-password makes the old password fail and the new one work", async ({ page }) => {
  test.setTimeout(180_000)
  const protectedBytes = await protectSample(page)

  await page.goto("/tools/pdf-change-password")
  await dropBytes(page, "sample-protected.pdf", protectedBytes)
  await field(page, "currentPassword").fill(ownerPassword)
  await field(page, "confirmCurrentPassword").fill(ownerPassword)
  await field(page, "newUserPassword").fill("next-user")
  await field(page, "newOwnerPassword").fill("next-owner")
  await page.locator('[data-field-path="allowPrint"] button.switch').click()
  await page.locator('[data-field-path="allowModify"] button.switch').click()
  await expect(page.locator('[data-field-path="allowPrint"] button.switch')).toHaveAttribute(
    "aria-checked",
    "false",
  )
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText("Changed the passwords", {
    timeout: 60_000,
  })
  const { bytes } = await downloadFirstFile(page)
  await expect(pdfText(bytes, samplePassword)).rejects.toBeTruthy()
  expect(await pdfText(bytes, "next-user")).toContain("Liteutils sample invoice")
})

test("pdf restrict sets advisory permissions with an empty user password", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/pdf-restrict")
  await page.getByTestId("job-sample").click()
  await field(page, "ownerPassword").fill(ownerPassword)
  await page.locator('[data-field-path="allowPrint"] button.switch').click()
  await page.locator('[data-field-path="allowModify"] button.switch').click()
  await page.locator('[data-field-path="allowExtract"] button.switch').click()
  await expect(page.locator('[data-field-path="allowPrint"] button.switch')).toHaveAttribute(
    "aria-checked",
    "false",
  )
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText("Restricted sample.pdf", {
    timeout: 60_000,
  })
  await expect(page.getByTestId("job-result")).toContainText("Permissions are advisory, not DRM")
  await expect(page.getByTestId("job-result")).toContainText("Anyone can open")
  await expect(page.getByTestId("job-result")).toContainText(/Permissions\s*None/)
  const { bytes } = await downloadFirstFile(page)
  expect(await pdfText(bytes)).toContain("Liteutils sample invoice")
})

test("cancelling a protected PDF job terminates the worker and a retry succeeds", async ({
  page,
}) => {
  test.setTimeout(180_000)
  await page.route("**/qpdf-core-*.wasm", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 5_000))
    await route.continue()
  })
  await page.goto("/tools/pdf-protect")
  await page.getByTestId("job-sample").click()
  await field(page, "userPassword").fill(samplePassword)
  await field(page, "ownerPassword").fill(ownerPassword)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-cancel")).toBeVisible({ timeout: 30_000 })
  await page.getByTestId("job-cancel").click()
  await expect(page.getByTestId("job-cancelled")).toBeVisible({ timeout: 30_000 })
  await page.unroute("**/qpdf-core-*.wasm")

  const startsAfterCancel = await page.evaluate(() => {
    const value = Reflect.get(globalThis, "__liteutilsJobWorkerStarts")
    return typeof value === "number" ? value : 0
  })
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText("Protected sample.pdf", {
    timeout: 60_000,
  })
  const startsAfterRetry = await page.evaluate(() => {
    const value = Reflect.get(globalThis, "__liteutilsJobWorkerStarts")
    return typeof value === "number" ? value : 0
  })
  expect(startsAfterRetry).toBeGreaterThan(startsAfterCancel)
})
