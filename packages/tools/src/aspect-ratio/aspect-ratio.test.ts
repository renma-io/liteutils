import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { heightForWidth, simplifyRatio } from "./ratio.ts"

const metric = (result: ReturnType<typeof computeWith>): string => {
  const block = result.blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block.value
}

describe("aspect-ratio", () => {
  it("declares the design calculator and its preset copy", () => {
    expect(meta.id).toBe("aspect-ratio")
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("text")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["aspect-ratio", "Aspect Ratio Calculator", "design"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("runs the preset defaults", () => {
    const [result] = runPresetDefaults(definition)
    expect(result).toMatchObject({ primaryText: expect.stringContaining("Aspect ratio: 16:9") })
    expect(metric(result!)).toBe("16:9")
  })

  it("reduces common photo, video and square sizes", () => {
    expect(simplifyRatio(1920, 1080)).toMatchObject({ label: "16:9", orientation: "landscape" })
    expect(simplifyRatio(1440, 1080)).toMatchObject({ label: "4:3", orientation: "landscape" })
    expect(simplifyRatio(1080, 1920)).toMatchObject({ label: "9:16", orientation: "portrait" })
    expect(simplifyRatio(500, 500)).toMatchObject({ label: "1:1", orientation: "square" })
    expect(simplifyRatio(1.85, 1)).toMatchObject({ label: "37:20" })
    expect(simplifyRatio(1000, 750)).toMatchObject({ label: "4:3" })
  })

  it("finds the matching height and keeps it whole", () => {
    expect(heightForWidth(1920, 1080, 1280)).toBe(720)
    expect(heightForWidth(1920, 1080, 1000)).toBe(563)
    const result = computeWith(definition, { width: 1920, height: 1080, targetWidth: 1280 })
    expect(result.primaryText).toContain("At 1280 px wide, the matching height is 720 px.")
    expect(result.blocks[1]).toMatchObject({ kind: "metric", value: "720 px" })
  })

  it("handles a one-pixel edge and a huge frame without a notice", () => {
    expect(simplifyRatio(1, 1).label).toBe("1:1")
    const huge = computeWith(definition, { width: 20_000, height: 20_000 })
    expect(huge.primaryText).toContain("Aspect ratio: 1:1")
    expect(huge.primaryText).toContain("400.00 MP")
  })
})
