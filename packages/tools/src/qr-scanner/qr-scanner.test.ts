import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context } from "../_shared/fileFixtures.ts"
import { makePng } from "../_shared/pdfFixtures.ts"

type QrValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<QrValues> = {}): QrValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<QrValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "qr-scanner" }, context())

describe("qr-scanner", () => {
  it("declares a main-thread optional-file scanner", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["image"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"],
      multiple: false,
      min: 0,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.primaryAction).toBe("Read code")
    expect(meta.presets[0]?.slug).toBe("qr-scanner")
  })

  it("keeps the frozen no-code fallback instead of failing the job", async () => {
    const result = await run([makePng("blank.png")])
    expect(result.primaryText).toContain("No QR code found.")
    expect(result.primaryText).toContain("Source: blank.png")
    expect(result.primaryText).toContain("browser canvas")
  })

  it("asks for a file or payload when both are empty", async () => {
    await expect(run([])).rejects.toThrow(/Stage a QR image/u)
  })

  it("maps the legacy payload option", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("qr-scanner has no legacyOptions")
    expect(legacy({}, "qr-scanner")).toEqual({ payload: "" })
    expect(legacy({ payload: "hello" }, "qr-scanner")).toEqual({ payload: "hello" })
  })
})
