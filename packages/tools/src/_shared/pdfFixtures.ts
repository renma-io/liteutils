import { PDFDocument, StandardFonts, rgb } from "pdf-lib"
import type { JobContext } from "@liteutils/toolkit"

/**
 * Test-only builders for the PDF job suite.
 *
 * pdf-lib runs in Node as well as the browser, so the tests generate their
 * inputs instead of carrying binary fixtures. Nothing here is imported by a
 * job implementation or the app bundle.
 */

export const makePdf = async (
  name: string,
  pageCount: number,
  label = "Liteutils",
): Promise<File> => {
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  for (let index = 0; index < pageCount; index += 1) {
    const page = document.addPage([300, 400])
    page.drawText(`${label} page ${index + 1}`, {
      x: 32,
      y: 340,
      size: 16,
      font,
      color: rgb(0.13, 0.11, 0.09),
    })
  }
  const bytes = await document.save()
  return new File([Uint8Array.from(bytes)], name, { type: "application/pdf" })
}

export const makeFormPdf = async (name: string): Promise<File> => {
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  const page = document.addPage([300, 400])
  page.drawText("Liteutils form", { x: 32, y: 360, size: 16, font })
  const form = document.getForm()
  const nameField = form.createTextField("name")
  nameField.setText("Ada Lovelace")
  nameField.addToPage(page, { x: 32, y: 300, width: 220, height: 24 })
  const terms = form.createCheckBox("terms")
  terms.addToPage(page, { x: 32, y: 260, width: 16, height: 16 })
  terms.check()
  const bytes = await document.save()
  return new File([Uint8Array.from(bytes)], name, { type: "application/pdf" })
}

export const textFile = (name = "notes.txt", text = "not a pdf"): File =>
  new File([text], name, { type: "text/plain" })

const PNG_1X1 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nXQAAAAASUVORK5CYII="

const JPEG_1X1 =
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q=="

const bytesFromBase64 = (value: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

export const makePng = (name = "photo.png"): File =>
  new File([bytesFromBase64(PNG_1X1)], name, { type: "image/png" })

export const makeJpeg = (name = "photo.jpg"): File =>
  new File([bytesFromBase64(JPEG_1X1)], name, { type: "image/jpeg" })

export const context = (): JobContext => ({
  signal: new AbortController().signal,
  progress: () => undefined,
})

/** `%PDF-` is the only portable assertion; xref offsets move on every save. */
export const isPdfBytes = (bytes: Uint8Array): boolean =>
  new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-"
