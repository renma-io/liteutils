import { expect, test, type Page } from "@playwright/test"

const samplePassword = "user-password"
const ownerPassword = "owner-password"

const field = (page: Page, path: string) => page.locator(`[data-field-path="${path}"] input`)

const runProtect = async (page: Page): Promise<void> => {
  await page.goto("/tools/pdf-protect")
  await page.getByTestId("job-sample").click()
  await field(page, "userPassword").fill(samplePassword)
  await field(page, "ownerPassword").fill(ownerPassword)
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toContainText("Protected sample.pdf", {
    timeout: 90_000,
  })
}

test("pdf protect works offline after the wasm and worker were cached once", async ({
  page,
  context,
}) => {
  test.setTimeout(240_000)
  await page.goto("/tools/pdf-protect")
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 30_000,
    })
    .toBe(true)

  const wasmRequests: Array<string> = []
  page.on("request", (request) => {
    if (request.url().includes("/assets/qpdf-core-") && request.url().endsWith(".wasm")) {
      wasmRequests.push(request.url())
    }
  })

  await runProtect(page)
  expect(wasmRequests.length).toBeGreaterThan(0)
  const cached = await page.evaluate(async () => {
    const names = await caches.keys()
    const wasm = await caches.open("liteutils-wasm-v1")
    return { names, wasmEntries: (await wasm.keys()).map((request) => request.url) }
  })
  expect(cached.names).toContain("liteutils-wasm-v1")
  expect(cached.wasmEntries.some((url) => url.endsWith(".wasm"))).toBe(true)

  await context.setOffline(true)
  try {
    await runProtect(page)
    await expect(page.getByTestId("job-result")).toContainText("Keep the owner password safe")
    await expect(page.getByTestId("job-result")).not.toContainText("could not be loaded")
  } finally {
    await context.setOffline(false)
  }
})
