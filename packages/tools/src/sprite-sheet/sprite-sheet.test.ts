import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { atlasJson, spriteGeometry, uniqueNames } from "./layout.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"

type SpriteValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<SpriteValues> = {}): SpriteValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("sprite-sheet", () => {
  it("declares the sprite job and the inventory slug", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({ tokens: ["image"], multiple: true, min: 1, max: 60 })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.columns).toMatchObject({ default: 4, min: 2, max: 16 })
    expect(meta.fields.cellSize).toMatchObject({ default: 128, min: 16, max: 1024 })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["sprite-sheet-generator", "Sprite Sheet Generator", "images"],
    ])
    expect(meta.presets[0]?.alsoIn).toEqual(["developer", "design"])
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
      cellSize: 128,
      padding: 0,
      fit: "contain",
      background: "transparent",
      atlas: true,
      outputName: "spritesheet.png",
    })
  })

  it("places a fixed-cell grid with padding and rows", () => {
    const geometry = spriteGeometry(["a.png", "b.png", "c.png"], 4, 128, 8)
    expect(geometry.width).toBe(8 * 2 + 4 * 128 + 3 * 8)
    expect(geometry.height).toBe(8 * 2 + 128)
    expect(geometry.rows).toBe(1)
    expect(geometry.frames[0]).toEqual({
      name: "a.png",
      x: 8,
      y: 8,
      width: 128,
      height: 128,
    })
    expect(geometry.frames[2]).toEqual({
      name: "c.png",
      x: 8 + 2 * 136,
      y: 8,
      width: 128,
      height: 128,
    })
  })

  it("writes an atlas that round-trips through JSON", () => {
    const geometry = spriteGeometry(["a.png", "b.png"], 2, 32, 0)
    const parsed = JSON.parse(atlasJson(geometry)) as {
      meta: { width: number; height: number; rows: number; cell: number }
      frames: ReadonlyArray<{ name: string; x: number; y: number }>
    }
    expect(parsed.meta).toEqual({ width: 64, height: 32, rows: 1, cell: 32 })
    expect(parsed.frames).toEqual([
      { name: "a.png", x: 0, y: 0, width: 32, height: 32 },
      { name: "b.png", x: 32, y: 0, width: 32, height: 32 },
    ])
  })

  it("makes duplicate names unique without changing the first", () => {
    expect(uniqueNames([{ name: "icon.png" }, { name: "icon.png" }, { name: "icon" }])).toEqual([
      "icon.png",
      "icon-2.png",
      "icon",
    ])
  })

  it("returns a notice instead of throwing for empty or non-image input", async () => {
    const empty = await definition.run(
      { files: [], values: values(), presetSlug: "sprite-sheet-generator" },
      context(),
    )
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const wrong = await definition.run(
      {
        files: [textFile("notes.txt", "not an image")],
        values: values(),
        presetSlug: "sprite-sheet-generator",
      },
      context(),
    )
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
