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

const legacyText = (celsius: string, fahrenheit: string, gas: string, fan: string): string =>
  [
    `${celsius} °C`,
    `${fahrenheit} °F`,
    `Gas mark ${gas}`,
    `${fan} °C fan`,
    "",
    "Fan ovens usually run hotter; subtract about 20 °C or check your manual.",
  ].join("\n")

describe("temperature-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(legacyText("180", "356", "4", "160"))
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Temperature",
      value: "180 °C",
      caption: "356 °F · Gas mark 4 · 160 °C fan",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Fahrenheit", value: "356 °F" },
      { label: "Gas mark", value: "4" },
      { label: "Fan oven", value: "160 °C" },
    ])
  })

  it("matches known Celsius and Fahrenheit settings", () => {
    const hot = computeWith(definition, { temperature: 200 })
    const american = computeWith(definition, { temperature: 350, unit: "f" })

    expect(hot.primaryText).toBe(legacyText("200", "392", "6", "180"))
    expect(american.primaryText).toBe(legacyText("177", "350", "4", "157"))
    expect(metricOf(american.blocks).value).toBe("177 °C")
  })

  it("uses the legacy gas mark steps and the fallback quarter mark", () => {
    expect(statsOf(computeWith(definition, { temperature: 139 }).blocks).items[1]).toEqual({
      label: "Gas mark",
      value: "0.25",
    })
    expect(statsOf(computeWith(definition, { temperature: 140 }).blocks).items[1]).toEqual({
      label: "Gas mark",
      value: "1",
    })
    expect(statsOf(computeWith(definition, { temperature: 220 }).blocks).items[1]).toEqual({
      label: "Gas mark",
      value: "7",
    })
    expect(statsOf(computeWith(definition, { temperature: 240 }).blocks).items[1]).toEqual({
      label: "Gas mark",
      value: "9",
    })
    expect(statsOf(computeWith(definition, { temperature: 260 }).blocks).items[1]).toEqual({
      label: "Gas mark",
      value: "9",
    })
  })

  it("rounds converted decimals to whole degrees", () => {
    const result = computeWith(definition, { temperature: 375, unit: "f" })

    expect(result.primaryText).toBe(legacyText("191", "375", "5", "171"))
    expect(metricOf(result.blocks)).toMatchObject({
      value: "191 °C",
      caption: "375 °F · Gas mark 5 · 171 °C fan",
    })
  })

  it("returns a notice below absolute zero", () => {
    expect(computeWith(definition, { temperature: -300 }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That is below absolute zero.",
    })
    expect(computeWith(definition, { temperature: -500, unit: "f" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That is below absolute zero.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("temperature-converter has no legacyOptions")

    expect(legacyOptions({}, "oven-temperature-converter")).toEqual({
      temperature: 180,
      unit: "c",
    })
    expect(legacyOptions({ temperature: "350", unit: "f" }, "oven-temperature-converter")).toEqual({
      temperature: 350,
      unit: "f",
    })
    expect(
      legacyOptions({ temperature: "hot", unit: "bogus" }, "oven-temperature-converter"),
    ).toEqual({ temperature: 180, unit: "c" })
  })

  it("ships the renamed preset with its legacy slug and complete copy", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "temperature-converter",
      name: "Temperature Converter",
      category: "utilities",
      alsoIn: ["kitchen"],
      legacySlugs: ["oven-temperature-converter"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.temperature).toMatchObject({ type: "number", default: 180, min: -500 })
    expect(meta.fields.unit).toMatchObject({ type: "choice", default: "c" })
  })
})
