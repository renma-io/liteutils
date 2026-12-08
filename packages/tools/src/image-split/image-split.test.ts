import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { tileCount, tileRects } from "./split.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"

type SplitValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<SplitValues> = {}): SplitValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("image-split", () => {
  it("declares the image grid job and its preset", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({ tokens: ["image"], multiple: false, min: 1 })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "many" })
    expect(meta.fields.columns).toMatchObject({ default: 3, min: 1, max: 8 })
    expect(meta.fields.rows).toMatchObject({ default: 3, min: 1, max: 8 })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["image-split", "Image Splitter", "images"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({ columns: 3, rows: 3 })
    expect(values({ columns: 1, rows: 1 })).toEqual({ columns: 1, rows: 1 })
  })

  it("covers the source exactly with integer tile boundaries", () => {
    const tiles = tileRects(640, 420, 3, 3)
    expect(tiles).toHaveLength(9)
    expect(tiles[0]).toMatchObject({ x: 0, y: 0, width: 213, height: 140, column: 0, row: 0 })
    expect(tiles[2]).toMatchObject({ x: 426, y: 0, width: 214, height: 140 })
    expect(tiles[8]).toMatchObject({ x: 426, y: 280, width: 214, height: 140 })
    for (const row of [0, 1, 2]) {
      const rowTiles = tiles.filter((tile) => tile.row === row)
      expect(rowTiles.reduce((sum, tile) => sum + tile.width, 0)).toBe(640)
    }
    for (const column of [0, 1, 2]) {
      const columnTiles = tiles.filter((tile) => tile.column === column)
      expect(columnTiles.reduce((sum, tile) => sum + tile.height, 0)).toBe(420)
    }
  })

  it("keeps a one-by-one split whole and caps a large grid", () => {
    expect(tileRects(17, 9, 1, 1)).toEqual([
      { x: 0, y: 0, width: 17, height: 9, column: 0, row: 0 },
    ])
    expect(tileCount(8, 8)).toBe(64)
    expect(tileCount(20, 20)).toBe(64)
  })

  it("returns a notice instead of throwing for empty or non-image input", async () => {
    const empty = await definition.run(
      { files: [], values: values(), presetSlug: "image-split" },
      context(),
    )
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const wrong = await definition.run(
      {
        files: [textFile("notes.txt", "not an image")],
        values: values(),
        presetSlug: "image-split",
      },
      context(),
    )
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
