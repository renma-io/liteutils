import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { context, textFile } from "../_shared/pdfFixtures.ts"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  applyRedactions,
  normalizeRegion,
  pixelRectOf,
  redactImageFile,
  toolLabel,
  type RedactFrame,
  type RedactValues,
} from "./redact.ts"

type RedactFields = ValuesOf<typeof meta.fields>

const valuesFor = (presetIndex: number): RedactValues => {
  const preset = meta.presets[presetIndex]
  if (preset === undefined) throw new Error("missing preset")
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  const extras = preset as {
    readonly defaults?: Partial<RedactFields>
    readonly locked?: Partial<RedactFields>
  }
  Object.assign(raw, extras.defaults, extras.locked)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const pixelFrame = (): RedactFrame => {
  const width = 4
  const height = 4
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      data[offset] = x * 40 + y * 10
      data[offset + 1] = 100
      data[offset + 2] = 200
      data[offset + 3] = 255
    }
  }
  return { data, width, height }
}

const redAt = (data: Uint8ClampedArray, frame: RedactFrame, x: number, y: number): number =>
  data[(y * frame.width + x) * 4] ?? -1

describe("image-redact", () => {
  it("covers both inventory rows and locks pixelate on its preset", () => {
    expect(meta.id).toBe("image-redact")
    expect(meta.kind).toBe("workspace")
    expect(meta.chain).toBe(false)
    expect(definition.component).toBeTypeOf("function")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["image-redact", "Blur & Redact", "images"],
      ["image-pixelate", "Pixelate", "images"],
    ])
    expect(meta.presets[0]?.alsoIn).toEqual(["security"])
    expect(meta.presets[1]?.locked).toEqual({ tool: "pixelate" })
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })

  it("decodes every preset's defaults from its fields", () => {
    expect(valuesFor(0)).toMatchObject({ tool: "blur", blurRadius: 12, outputName: "redacted.png" })
    expect(valuesFor(1)).toMatchObject({
      tool: "pixelate",
      blockSize: 16,
      outputName: "pixelated.png",
    })
  })

  it("averages each block of a pixelated region", () => {
    const frame = pixelFrame()
    const data = applyRedactions(frame, [{ x: 0, y: 0, width: 1, height: 1 }], {
      ...valuesFor(1),
      blockSize: 2,
    })
    expect(redAt(data, frame, 0, 0)).toBe(25)
    expect(redAt(data, frame, 1, 1)).toBe(25)
    expect(redAt(data, frame, 2, 0)).toBe(105)
    expect(redAt(data, frame, 3, 1)).toBe(105)
    expect(redAt(data, frame, 0, 2)).toBe(45)
    expect(redAt(data, frame, 2, 2)).toBe(125)
    expect(redAt(data, frame, 3, 3)).toBe(125)
  })

  it("fills a solid region without touching the rest of the frame", () => {
    const frame = pixelFrame()
    const data = applyRedactions(frame, [{ x: 0.5, y: 0.5, width: 0.5, height: 0.5 }], {
      ...valuesFor(0),
      tool: "solid",
      solidColor: "#0A141E",
    })
    expect(redAt(data, frame, 2, 2)).toBe(10)
    expect(data[(2 * 4 + 2) * 4 + 1]).toBe(20)
    expect(data[(2 * 4 + 2) * 4 + 2]).toBe(30)
    expect(redAt(data, frame, 1, 1)).toBe(50)
    expect(redAt(data, frame, 0, 0)).toBe(0)
  })

  it("blurs the selected area and keeps outside pixels unchanged", () => {
    const width = 5
    const height = 5
    const data = new Uint8ClampedArray(width * height * 4)
    for (let index = 0; index < width * height; index += 1) {
      data[index * 4 + 3] = 255
    }
    const center = (2 * width + 2) * 4
    data[center] = 255
    data[center + 1] = 255
    data[center + 2] = 255
    const frame = { data, width, height }
    const blurred = applyRedactions(frame, [{ x: 0.2, y: 0.2, width: 0.6, height: 0.6 }], {
      ...valuesFor(0),
      tool: "blur",
      blurRadius: 1,
    })
    const centerRed = blurred[center] ?? 0
    expect(centerRed).toBeGreaterThan(0)
    expect(centerRed).toBeLessThan(90)
    expect(blurred[0]).toBe(0)
    expect(blurred[blurred.length - 4]).toBe(0)
  })

  it("clamps and rejects regions, and maps them to pixel rectangles", () => {
    expect(normalizeRegion({ x: -0.2, y: 0.8, width: 0.5, height: 0.5 })).toEqual({
      x: 0,
      y: 0.8,
      width: 0.3,
      height: 0.2,
    })
    expect(normalizeRegion({ x: 0.5, y: 0.5, width: 0, height: 0.2 })).toBeUndefined()
    expect(pixelRectOf({ x: 0.5, y: 0.5, width: 0.5, height: 0.5 }, 4, 4)).toEqual({
      x: 2,
      y: 2,
      width: 2,
      height: 2,
    })
    expect(toolLabel("pixelate")).toBe("Pixelate")
  })

  it("refuses to export without a region or with a non-image", async () => {
    await expect(
      redactImageFile(textFile(), valuesFor(0), [], () => undefined, context().signal),
    ).rejects.toThrow("Add at least one region before exporting.")
    await expect(
      redactImageFile(
        textFile(),
        valuesFor(0),
        [{ x: 0.1, y: 0.1, width: 0.2, height: 0.2 }],
        () => undefined,
        context().signal,
      ),
    ).rejects.toThrow("not an image")
  })
})
