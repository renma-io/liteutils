import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { spacingCss, spacingScale } from "./scale.ts"

describe("spacing-calculator", () => {
  it("declares the design scale and its preset copy", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("css")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["spacing-calculator", "Spacing Calculator", "design"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("runs the default scale and puts the CSS first", () => {
    const [result] = runPresetDefaults(definition)
    expect(result?.blocks[0]?.kind).toBe("code")
    expect(result?.primaryText).toContain("--space-1: 0.25rem;")
    expect(result?.primaryText).toContain("--space-8: 4.2715rem;")
  })

  it("multiplies the base by the ratio for every step", () => {
    const steps = spacingScale(4, 1.5, 3, 16)
    expect(steps.map((step) => step.pixels)).toEqual([4, 6, 9])
    expect(steps.map((step) => step.rem)).toEqual([0.25, 0.375, 0.5625])
    expect(spacingCss(steps)).toBe(
      ":root {\n  --space-1: 0.25rem;\n  --space-2: 0.375rem;\n  --space-3: 0.5625rem;\n}",
    )
  })

  it("accepts the full range without producing a notice", () => {
    const large = computeWith(definition, { base: 1, ratio: 1.05, steps: 16, root: 8 })
    expect(large.primaryText).toContain("--space-16:")
    const huge = computeWith(definition, { base: 64, ratio: 3, steps: 16 })
    expect(huge.primaryText).toContain("--space-16:")
    expect(huge.primaryText).toContain("57395628rem")
    expect(huge.blocks[0]?.kind).toBe("code")
  })
})
