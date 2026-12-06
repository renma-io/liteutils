import { expect, test } from "@playwright/test"

const textFile = {
  name: "shelf-notes.txt",
  mimeType: "text/plain",
  buffer: Buffer.from("The desk remembers.\nNo uploads, no tabs lost.\n"),
}

const svgFile = {
  name: "shelf-card.svg",
  mimeType: "image/svg+xml",
  buffer: Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#2a9d8f"/><circle cx="60" cy="40" r="24" fill="#f4f0e8"/></svg>`,
  ),
}

const pdfFile = {
  name: "shelf-sheet.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from(`%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] >>
endobj
trailer
<< /Root 1 0 R >>
%%EOF
`),
}

test("a text file previews inline, closes, and lands in history", async ({ page }) => {
  await page.goto("/desk")
  await page.getByTestId("desk-file-input").setInputFiles(textFile)

  const card = page.locator(".desk-card", { hasText: textFile.name })
  await expect(card).toBeVisible()
  await card.getByRole("button", { name: "Preview" }).click()

  const preview = page.getByTestId("desk-preview")
  await expect(preview).toBeVisible()
  await expect(preview.locator("pre")).toContainText("The desk remembers.")

  await preview.getByRole("button", { name: "Close preview" }).click()
  await expect(page.getByTestId("desk-preview")).toHaveCount(0)

  const history = page.getByTestId("desk-history")
  await expect(history).toContainText(textFile.name)
  await expect(history).toContainText("Recent files")

  await page.getByTestId("clear-history").click()
  await expect(history).toContainText("Files you save, preview, or download will appear here.")
})

test("an image file previews as an image", async ({ page }) => {
  await page.goto("/desk")
  await page.getByTestId("desk-file-input").setInputFiles(svgFile)

  const card = page.locator(".desk-card", { hasText: svgFile.name })
  await expect(card).toBeVisible()
  await expect(card).toHaveAttribute("draggable", "true")
  const dragData = await card.evaluate((node) => {
    const transfer = new DataTransfer()
    node.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: transfer }))
    return {
      text: transfer.getData("text/plain"),
      desk: transfer.getData("application/x-liteutils-desk-id"),
    }
  })
  expect(dragData.text.length).toBeGreaterThan(0)
  expect(dragData.desk).toBe(dragData.text)

  await card.getByRole("button", { name: "Preview" }).click()

  const preview = page.getByTestId("desk-preview")
  await expect(preview.locator("img")).toBeVisible()
  await expect(preview.locator("img")).toHaveAttribute("src", /^blob:/)
  await preview.getByRole("button", { name: "Close preview" }).click()
  await expect(page.getByTestId("desk-preview")).toHaveCount(0)
})

test("dropping files on the Desk saves them there", async ({ page }) => {
  await page.goto("/desk")
  const transfer = await page.evaluateHandle(() => {
    const data = new DataTransfer()
    data.items.add(new File(["dropped locally\n"], "dropped-note.txt", { type: "text/plain" }))
    return data
  })
  const desk = page.locator(".desk-page")
  await desk.dispatchEvent("dragenter", { dataTransfer: transfer })
  await desk.dispatchEvent("dragover", { dataTransfer: transfer })
  await desk.dispatchEvent("drop", { dataTransfer: transfer })

  await expect(page.locator(".desk-card", { hasText: "dropped-note.txt" })).toBeVisible()
  await expect(page.locator(".desk-card", { hasText: "dropped-note.txt" })).toHaveCount(1)
})

test("a PDF previews in an iframe", async ({ page }) => {
  await page.goto("/desk")
  await page.getByTestId("desk-file-input").setInputFiles(pdfFile)

  const card = page.locator(".desk-card", { hasText: pdfFile.name })
  await expect(card).toBeVisible()
  await card.getByRole("button", { name: "Preview" }).click()

  const preview = page.getByTestId("desk-preview")
  await expect(preview.locator("iframe")).toBeVisible()
  await expect(preview.locator("iframe")).toHaveAttribute("src", /^blob:/)
  await preview.getByRole("button", { name: "Close preview" }).click()
  await expect(page.getByTestId("desk-preview")).toHaveCount(0)
})

test("Make room reports zero when every file is pinned", async ({ page }) => {
  await page.goto("/desk")
  await page.getByTestId("desk-evict").click()
  await expect(page.getByTestId("desk-status")).toContainText("Nothing to evict")

  await page.getByTestId("desk-file-input").setInputFiles(textFile)
  const card = page.locator(".desk-card", { hasText: textFile.name })
  await expect(card).toBeVisible()
  await card.getByRole("button", { name: "Pin" }).click()
  await expect(card.getByRole("button", { name: "Unpin" })).toBeVisible()

  await page.getByTestId("desk-evict").click()
  await expect(page.getByTestId("desk-status")).toContainText("Nothing to evict")
  await expect(card).toBeVisible()
})

test("history shows a recent tool and links back to it", async ({ page }) => {
  await page.goto("/tools/json-formatter")
  await page.goto("/desk")

  // Tool visits are recorded by the app orchestrator through HistoryRecordTool.
  // Keep this test focused on the Desk UI until that route hook is wired.
  await page.evaluate(() => {
    const key = "liteutils-history-v1"
    const raw = localStorage.getItem(key)
    const state =
      raw === null
        ? { tools: [], files: [] }
        : (JSON.parse(raw) as { tools: unknown[]; files: unknown[] })
    state.tools = [
      { slug: "json-formatter", name: "JSON Formatter", at: Date.now() },
      ...state.tools,
    ]
    localStorage.setItem(key, JSON.stringify(state))
  })
  await page.reload()

  const history = page.getByTestId("desk-history")
  await expect(history).toContainText("Recent tools")
  await history.getByRole("link", { name: "JSON Formatter" }).click()
  await expect(page).toHaveURL(/\/tools\/json-formatter$/)
})
