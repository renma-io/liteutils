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

const legacyText = (
  label: string,
  measure: string,
  size: string,
  depth: string,
  area: string,
  volume: string,
  square: string,
  round: string,
): string =>
  [
    `${label} pan: ${size} cm ${measure} · ${depth} cm deep`,
    `Area: ${area} cm² · volume: ${volume} L`,
    "",
    `Equivalent square side: ${square} cm`,
    `Equivalent round diameter: ${round} cm`,
    "",
    "Matched by area at the same depth. If the depth changes, match the volume instead.",
  ].join("\n")

describe("baking-pan-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      legacyText("Round", "across", "20", "5", "314.2", "1.57", "17.7", "20"),
    )
    expect(metricOf(result.blocks)).toEqual({
      kind: "metric",
      label: "Area",
      value: "314.2 cm²",
      caption: "Round pan 20 cm across · 5 cm deep · 1.57 L",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Volume", value: "1.57 L" },
      { label: "Equivalent square", value: "17.7 cm side" },
      { label: "Equivalent round", value: "20 cm diameter" },
    ])
  })

  it("matches a known square pan", () => {
    const result = computeWith(definition, { shape: "square", diameter: 20, depth: 5 })

    expect(result.primaryText).toBe(
      legacyText("Square", "side", "20", "5", "400", "2", "20", "22.6"),
    )
    expect(metricOf(result.blocks).value).toBe("400 cm²")
  })

  it("matches a known 23 cm round pan", () => {
    const result = computeWith(definition, { shape: "round", diameter: 23, depth: 5 })

    expect(result.primaryText).toBe(
      legacyText("Round", "across", "23", "5", "415.5", "2.08", "20.4", "23"),
    )
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Volume", value: "2.08 L" },
      { label: "Equivalent square", value: "20.4 cm side" },
      { label: "Equivalent round", value: "23 cm diameter" },
    ])
  })

  it("changes the volume when the depth changes", () => {
    const shallow = computeWith(definition, { diameter: 20, depth: 0.5 })
    const deep = computeWith(definition, { diameter: 20, depth: 10 })

    expect(statsOf(shallow.blocks).items[0]).toEqual({ label: "Volume", value: "0.16 L" })
    expect(statsOf(deep.blocks).items[0]).toEqual({ label: "Volume", value: "3.14 L" })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("baking-pan-converter has no legacyOptions")

    expect(legacyOptions({}, "baking-pan-converter")).toEqual({
      shape: "round",
      diameter: 20,
      depth: 5,
    })
    expect(
      legacyOptions({ shape: "square", diameter: "23", depth: "7.5" }, "baking-pan-converter"),
    ).toEqual({ shape: "square", diameter: 23, depth: 7.5 })
    expect(
      legacyOptions({ shape: "bogus", diameter: "wide", depth: "deep" }, "baking-pan-converter"),
    ).toEqual({ shape: "round", diameter: 20, depth: 5 })
    expect(legacyOptions({ diameter: "0.5", depth: "0" }, "baking-pan-converter")).toEqual({
      shape: "round",
      diameter: 1,
      depth: 0.5,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "baking-pan-converter",
      name: "Pan Match",
      category: "kitchen",
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.shape).toMatchObject({ type: "choice", default: "round" })
    expect(meta.fields.diameter).toMatchObject({ type: "number", default: 20, min: 1 })
    expect(meta.fields.depth).toMatchObject({ type: "number", default: 5, min: 0.5 })
  })
})
