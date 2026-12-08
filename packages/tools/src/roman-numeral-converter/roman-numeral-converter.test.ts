import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

describe("roman-numeral-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("MMXXVI")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Roman numeral",
      value: "MMXXVI",
      caption: "2026 in standard subtractive form",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Direction", value: "Number → Roman" },
      { label: "Range", value: "1–3999" },
      { label: "Standard form", value: "Yes" },
    ])
  })

  it("declares the inventory roman-numerals preset beside the existing page", () => {
    expect(
      meta.presets.map((preset) => [
        preset.slug,
        preset.name,
        preset.category,
        preset.alsoIn ?? [],
      ]),
    ).toEqual([
      ["roman-numeral-converter", "Roman Numeral Converter", "utilities", []],
      ["roman-numerals", "Roman Numerals", "utilities", []],
    ])
    const preset = meta.presets[1]
    expect(preset?.keywords.length ?? 0).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length ?? 0).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    expect(preset?.description.length ?? 0).toBeLessThanOrEqual(120)
    const results = runPresetDefaults(definition)
    expect(results[1]?.primaryText).toBe("MCMXCIV")
  })

  it("handles the ends of the range and every subtractive pair", () => {
    expect(computeWith(definition, { value: "1" }).primaryText).toBe("I")
    expect(computeWith(definition, { value: "4" }).primaryText).toBe("IV")
    expect(computeWith(definition, { value: "9" }).primaryText).toBe("IX")
    expect(computeWith(definition, { value: "40" }).primaryText).toBe("XL")
    expect(computeWith(definition, { value: "90" }).primaryText).toBe("XC")
    expect(computeWith(definition, { value: "400" }).primaryText).toBe("CD")
    expect(computeWith(definition, { value: "900" }).primaryText).toBe("CM")
    expect(computeWith(definition, { value: "3999" }).primaryText).toBe("MMMCMXCIX")
  })

  it("reads Roman numerals back, case-insensitively", () => {
    const upper = computeWith(definition, { mode: "roman-to-number", value: "MMXXVI" })
    expect(upper.primaryText).toBe("2026")
    expect(metricOf(upper.blocks)).toMatchObject({
      label: "Number",
      value: "2026",
      caption: "MMXXVI in standard subtractive form",
    })
    expect(statsOf(upper.blocks).items[0]).toEqual({
      label: "Direction",
      value: "Roman → number",
    })

    expect(computeWith(definition, { mode: "roman-to-number", value: "mmxxvi" }).primaryText).toBe(
      "2026",
    )
    expect(computeWith(definition, { mode: "roman-to-number", value: "IV" }).primaryText).toBe("4")
  })

  it("rejects out-of-range and non-standard numerals", () => {
    expect(computeWith(definition, { value: "0" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the number.",
      body: "Roman numerals here cover 1 to 3999.",
    })
    expect(computeWith(definition, { value: "4000" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the number.",
    })
    expect(computeWith(definition, { value: "2026.5" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the number.",
      body: "Enter a whole number from 1 to 3999.",
    })
    expect(
      computeWith(definition, { mode: "roman-to-number", value: "IIII" }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the Roman numeral.",
      body: "That is not the standard form. 4 is written IV.",
    })
    expect(
      computeWith(definition, { mode: "roman-to-number", value: "IC" }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      body: "That is not the standard form. 99 is written XCIX.",
    })
    expect(
      computeWith(definition, { mode: "roman-to-number", value: "MMMM" }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      body: "Roman numerals here cover 1 to 3999.",
    })
  })

  it("rejects an empty or unknown Roman numeral", () => {
    expect(
      computeWith(definition, { mode: "roman-to-number", value: " " }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the Roman numeral.",
      body: "Enter a Roman numeral.",
    })
    expect(
      computeWith(definition, { mode: "roman-to-number", value: "Q" }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      body: '"Q" is not a Roman numeral.',
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) {
      throw new Error("roman-numeral-converter has no legacyOptions")
    }

    expect(legacyOptions({}, "roman-numeral-converter")).toEqual({
      mode: "number-to-roman",
      value: "2026",
    })
    expect(
      legacyOptions({ mode: "roman-to-number", value: "MMXXVI" }, "roman-numeral-converter"),
    ).toEqual({ mode: "roman-to-number", value: "MMXXVI" })
    expect(legacyOptions({ mode: "bogus" }, "roman-numeral-converter")).toEqual({
      mode: "number-to-roman",
      value: "2026",
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "roman-numeral-converter",
      name: "Roman Numeral Converter",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "number-to-roman" })
    expect(meta.fields.value).toMatchObject({ type: "text", default: "2026" })
  })
})
