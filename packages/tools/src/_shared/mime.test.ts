import { describe, expect, it } from "vitest"
import { extensionName, fileExtension, mimeForName } from "./mime.ts"

describe("shared MIME helper", () => {
  it("matches extensions case-insensitively and falls back for unknown files", () => {
    expect(fileExtension("Report.PDF")).toBe(".pdf")
    expect(extensionName("archive.tar.gz")).toBe("gz")
    expect(mimeForName("photo.JPG")).toBe("image/jpeg")
    expect(mimeForName("notes.markdown")).toBe("text/markdown")
    expect(mimeForName("archive.tar.gz")).toBe("application/gzip")
    expect(mimeForName("LICENSE")).toBe("application/octet-stream")
    expect(mimeForName("LICENSE", "text/plain")).toBe("text/plain")
    expect(fileExtension("LICENSE")).toBe("")
  })
})
