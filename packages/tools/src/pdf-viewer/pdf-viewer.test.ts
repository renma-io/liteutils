import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { clampDpi, pageFor, pngName, previewDpi } from "./viewer.ts"
import { context } from "../_shared/pdfFixtures.ts"

type ViewerValues = ValuesOf<typeof meta.fields>

const valuesFor = (presetIndex: number): ViewerValues => {
  const preset = meta.presets[presetIndex]
  if (preset === undefined) throw new Error("missing preset")
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  const extras = preset as { readonly defaults?: Partial<ViewerValues> }
  Object.assign(raw, extras.defaults)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("pdf-viewer", () => {
  it("covers both inventory rows as a chainable workspace", () => {
    expect(meta.id).toBe("pdf-viewer")
    expect(meta.kind).toBe("workspace")
    expect(meta.sample).toBe("pdf")
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["pdf-viewer", "PDF Viewer", "pdf"],
      ["pdf-screenshot", "PDF Screenshot", "pdf"],
    ])
    expect(definition.batch?.runsIn).toBe("main")
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })

  it("decodes every preset's defaults", () => {
    expect(valuesFor(0)).toMatchObject({ page: 1, dpi: 150, outputName: "page.png" })
    expect(valuesFor(1)).toMatchObject({ page: 1, dpi: 150, outputName: "screenshot.png" })
  })

  it("clamps pages and resolution to real bounds", () => {
    expect(pageFor(0, 5)).toBe(1)
    expect(pageFor(3, 5)).toBe(3)
    expect(pageFor(99, 5)).toBe(5)
    expect(pageFor(2, 0)).toBe(1)
    expect(clampDpi(1)).toBe(36)
    expect(clampDpi(300)).toBe(300)
    expect(clampDpi(9000)).toBe(600)
    expect(previewDpi(100)).toBe(72)
    expect(previewDpi(25)).toBe(36)
    expect(previewDpi(300)).toBe(216)
  })

  it("normalises PNG names and keeps an existing extension", () => {
    expect(pngName("")).toBe("page.png")
    expect(pngName("screenshot")).toBe("screenshot.png")
    expect(pngName("page.PNG")).toBe("page.PNG")
    expect(pngName("../private/page")).toBe("..-private-page.png")
  })

  it("returns notices for a missing file and a non-PDF batch input", async () => {
    const batch = definition.batch
    if (batch === undefined) throw new Error("pdf-viewer has no batch")
    await expect(
      batch.run({ files: [], values: valuesFor(0), presetSlug: "pdf-viewer" }, context()),
    ).resolves.toMatchObject({ blocks: [{ kind: "notice" }] })
    await expect(
      batch.run(
        {
          files: [new File(["not a pdf"], "notes.txt", { type: "text/plain" })],
          values: valuesFor(0),
          presetSlug: "pdf-viewer",
        },
        context(),
      ),
    ).resolves.toMatchObject({ blocks: [{ kind: "notice" }] })
  })
})
