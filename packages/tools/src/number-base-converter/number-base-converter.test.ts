import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

describe("number-base-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("255 (base 10) = ff (base 16)")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Converted",
      value: "ff",
      caption: "255 in base 10 → base 16",
    })
    expect(tableOf(result.blocks)).toMatchObject({
      kind: "table",
      csvName: "base-conversions.csv",
      rows: [
        ["Base 2", "11111111"],
        ["Base 8", "377"],
        ["Base 10", "255"],
        ["Base 16", "ff"],
      ],
    })

    const binary = results[1]
    if (binary === undefined) throw new Error("the binary preset produced no result")
    expect(binary.primaryText).toBe("101010 (base 2) = 42 (base 10)")
    expect(metricOf(binary.blocks)).toMatchObject({
      label: "Converted",
      value: "42",
      caption: "101010 in base 2 → base 10",
    })
    expect(tableOf(binary.blocks).rows).toEqual([
      ["Base 2", "101010"],
      ["Base 8", "52"],
      ["Base 10", "42"],
      ["Base 16", "2a"],
    ])
  })

  it("locks the narrow binary preset to base 2 in and base 10 out", () => {
    const preset = meta.presets.find((candidate) => candidate.slug === "binary-to-decimal")
    expect(preset).toMatchObject({
      defaults: { value: "101010" },
      locked: { fromBase: 2, toBase: 10 },
    })

    const result = computeWith(definition, { value: "0b11111111", fromBase: 2, toBase: 10 })
    expect(result.primaryText).toBe("0b11111111 (base 2) = 255 (base 10)")
    expect(metricOf(result.blocks).value).toBe("255")
  })

  it("converts hex back to binary and handles a signed prefix", () => {
    const binary = computeWith(definition, { value: "ff", fromBase: 16, toBase: 2 })
    expect(binary.primaryText).toBe("ff (base 16) = 11111111 (base 2)")

    const signed = computeWith(definition, { value: "-0x1f", fromBase: 16, toBase: 10 })
    expect(signed.primaryText).toBe("-0x1f (base 16) = -31 (base 10)")
    expect(metricOf(signed.blocks).value).toBe("-31")
  })

  it("keeps every digit of a large integer", () => {
    const raw = "123456789012345678901234567890"
    const expected = BigInt(raw).toString(16)
    const result = computeWith(definition, { value: raw, fromBase: 10, toBase: 16 })
    expect(result.primaryText).toBe(`${raw} (base 10) = ${expected} (base 16)`)
    expect(metricOf(result.blocks).value).toBe(expected)
  })

  it("appends a custom target base to the table", () => {
    const result = computeWith(definition, { value: "255", fromBase: 10, toBase: 36 })
    expect(metricOf(result.blocks).value).toBe("73")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Base 2", "11111111"],
      ["Base 8", "377"],
      ["Base 10", "255"],
      ["Base 16", "ff"],
      ["Base 36", "73"],
    ])
  })

  it("returns notices for digits, bases and empty input", () => {
    expect(computeWith(definition, { value: "2", fromBase: 2 }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That number could not be converted.",
      body: '"2" is not a digit in base 2.',
    })
    expect(computeWith(definition, { value: "10", fromBase: 2.5 }).blocks[0]).toMatchObject({
      title: "Check the from base.",
    })
    expect(
      definition.compute(
        { value: "10", fromBase: 10, toBase: 40 },
        {
          now: new Date(0),
          random: () => 0.5,
          presetSlug: "number-base-converter",
          locale: "en-US",
        },
      ).blocks[0],
    ).toMatchObject({ title: "Check the to base." })
    expect(computeWith(definition, { value: " " }).blocks[0]).toMatchObject({
      title: "That number could not be converted.",
      body: "Enter a number to convert.",
    })
  })

  it("maps the old string options and their fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("number-base-converter has no legacyOptions")

    expect(legacyOptions({}, "number-base-converter")).toEqual({
      value: "255",
      fromBase: 10,
      toBase: 16,
    })
    expect(
      legacyOptions({ value: "ff", fromBase: "16", toBase: "2" }, "number-base-converter"),
    ).toEqual({ value: "ff", fromBase: 16, toBase: 2 })
    expect(
      legacyOptions(
        { value: "0b101", fromBase: "binary", toBase: "octal" },
        "number-base-converter",
      ),
    ).toEqual({ value: "0b101", fromBase: 10, toBase: 16 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "number-base-converter",
      name: "Number Base Converter",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.value).toMatchObject({ type: "text", default: "255" })
    expect(meta.fields.fromBase).toMatchObject({ type: "number", default: 10, min: 2, max: 36 })
    expect(meta.fields.toBase).toMatchObject({ type: "number", default: 16, min: 2, max: 36 })
  })

  it("ships the binary preset with complete copy and locked bases", () => {
    const preset = meta.presets.find((candidate) => candidate.slug === "binary-to-decimal")
    if (preset === undefined) throw new Error("binary-to-decimal is missing")

    expect(preset).toMatchObject({
      slug: "binary-to-decimal",
      name: "Binary to Decimal Converter",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.keywords.some((keyword) => keyword.includes("|"))).toBe(false)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
