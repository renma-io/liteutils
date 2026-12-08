import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { coverSourceRect, fitLabel, sheetGeometry } from "./layout.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"

type SheetValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<SheetValues> = {}): SheetValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("contact-sheet", () => {
  it("declares the image sheet job and its single preset", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({
      tokens: ["image"],
      mimes: ["image/*"],
      multiple: true,
      min: 1,
      max: 40,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.columns).toMatchObject({ default: 4, min: 2, max: 8 })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["contact-sheet", "Contact Sheet", "images"],
    ])
    expect(meta.presets[0]?.alsoIn).toEqual(["files"])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({
      columns: 4,
      cellSize: 240,
      gap: 12,
      padding: 24,
      labels: true,
      title: "Contact Sheet",
      background: "#F4F0E8",
      outputName: "contact-sheet.png",
    })
  })

  it("lays out a 4-column grid with title and label bands", () => {
    const layout = sheetGeometry({
      count: 5,
      columns: 4,
      cellSize: 240,
      gap: 12,
      padding: 24,
      labels: true,
      title: true,
    })
    expect(layout.width).toBe(24 * 2 + 4 * 240 + 3 * 12)
    expect(layout.rows).toBe(2)
    expect(layout.height).toBe(24 * 2 + 48 + 2 * (240 + 20) + 12)
    expect(layout.cells[0]).toEqual({ x: 24, y: 72 })
    expect(layout.cells[1]).toEqual({ x: 276, y: 72 })
    expect(layout.cells[4]).toEqual({ x: 24, y: 344 })
  })

  it("computes a centred square crop for cover cells", () => {
    expect(coverSourceRect(400, 200, 240)).toEqual({ x: 100, y: 0, width: 200, height: 200 })
    expect(coverSourceRect(200, 400, 240)).toEqual({ x: 0, y: 100, width: 200, height: 200 })
    expect(coverSourceRect(240, 240, 240)).toEqual({ x: 0, y: 0, width: 240, height: 240 })
  })

  it("shortens a long label with an ellipsis", () => {
    const measure = (value: string): number => value.length * 10
    expect(fitLabel("short.png", 100, measure)).toBe("short.png")
    expect(fitLabel("a-very-long-product-name.png", 100, measure)).toBe("a-very-lo…")
  })

  it("returns a notice instead of throwing for empty or non-image input", async () => {
    const empty = await definition.run(
      { files: [], values: values(), presetSlug: "contact-sheet" },
      context(),
    )
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const wrong = await definition.run(
      {
        files: [textFile("notes.txt", "not an image")],
        values: values(),
        presetSlug: "contact-sheet",
      },
      context(),
    )
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
