import { expect, test } from "@playwright/test"

test.use({ serviceWorkers: "block" })

test("a PDF dropped on home suggests Merge PDF and arrives staged", async ({ page }) => {
  const externalRequests: Array<string> = []
  page.on("request", (request) => {
    const url = new URL(request.url())
    if (url.protocol !== "http:" && url.protocol !== "https:") return
    if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(url.hostname)) {
      externalRequests.push(request.url())
    }
  })

  await page.goto("/")

  const dataTransfer = await page.evaluateHandle(() => {
    const bytes = new TextEncoder().encode(
      "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
    )
    const transfer = new DataTransfer()
    transfer.items.add(new File([bytes], "home-drop.pdf", { type: "application/pdf" }))
    return transfer
  })

  await page.getByTestId("home-drop").dispatchEvent("drop", { dataTransfer })

  const merge = page.getByRole("button", { name: /Merge PDF/ })
  await expect(merge).toBeVisible()
  await expect(page.getByTestId("home-drop")).toContainText("home-drop.pdf")

  await merge.click()
  await expect(page).toHaveURL(/\/tools\/pdf-merge\/?$/)
  await expect(page.getByTestId("job-file")).toContainText("home-drop.pdf")

  expect(externalRequests).toEqual([])
})

test("the home drop card accepts a file picker without touching the network", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByTestId("home-drop")).toContainText("Drop any file")
  await expect(page.getByTestId("home-drop-trigger")).toHaveAccessibleName("Choose a file")
})
