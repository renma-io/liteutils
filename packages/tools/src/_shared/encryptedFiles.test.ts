import { describe, expect, it } from "vitest"
import { decryptedName, encryptedName, mimeForName } from "./encryptedFiles.ts"

describe("encrypted file names", () => {
  it("adds one .enc suffix and refuses to double it", () => {
    expect(encryptedName("report.pdf")).toBe("report.pdf.enc")
    expect(encryptedName("report.pdf.enc")).toBe("report.pdf.enc")
    expect(encryptedName("REPORT.ENC")).toBe("REPORT.ENC")
  })

  it("strips .enc and otherwise marks the copy as decrypted", () => {
    expect(decryptedName("report.pdf.enc")).toBe("report.pdf")
    expect(decryptedName("notes.txt")).toBe("notes.decrypted.txt")
    expect(decryptedName("no-extension")).toBe("no-extension.decrypted")
  })

  it("maps known extensions and falls back to a byte stream", () => {
    expect(mimeForName("report.pdf")).toBe("application/pdf")
    expect(mimeForName("photo.JPG")).toBe("image/jpeg")
    expect(mimeForName("archive.unknownext")).toBe("application/octet-stream")
  })
})
