import { describe, expect, it } from "vitest"
import type { CodeBlock, MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric block")
  return block as MetricBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

describe("reading-time", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      ["Words: 44", "Reading: 13 sec (200 wpm)", "Speaking: 20 sec (130 wpm)"].join("\n"),
    )
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Reading time",
      value: "13 sec",
      caption: "200 words per minute",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Words", value: "44" },
      { label: "Reading", value: "13 sec at 200 wpm" },
      { label: "Speaking", value: "20 sec at 130 wpm" },
    ])
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "text",
      fileName: "reading-time.txt",
      code: result.primaryText,
    })
  })

  it("estimates a 500-word passage at the default speeds", () => {
    const result = computeWith(definition, { text: "word ".repeat(500) })
    expect(result.primaryText).toBe(
      ["Words: 500", "Reading: 2 min 30 sec (200 wpm)", "Speaking: 3 min 51 sec (130 wpm)"].join(
        "\n",
      ),
    )
    expect(metricOf(result.blocks).value).toBe("2 min 30 sec")
  })

  it("honours custom reading and speaking speeds", () => {
    const result = computeWith(definition, {
      text: "word ".repeat(100),
      wpm: 100,
      speakingWpm: 50,
    })
    expect(result.primaryText).toBe(
      ["Words: 100", "Reading: 1 min (100 wpm)", "Speaking: 2 min (50 wpm)"].join("\n"),
    )
  })

  it("returns zero minutes for empty or punctuation-only text", () => {
    for (const text of ["", "!? ... —"]) {
      const result = computeWith(definition, { text })
      expect(result.primaryText).toBe(
        ["Words: 0", "Reading: 0 min (200 wpm)", "Speaking: 0 min (130 wpm)"].join("\n"),
      )
      expect(metricOf(result.blocks).value).toBe("0 min")
    }
  })

  it("counts apostrophes and hyphens inside words but not standalone punctuation", () => {
    const result = computeWith(definition, {
      text: "Don't stop: state-of-the-art, 2026! — really?",
    })
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Words", value: "5" })
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("reading-time has no legacyOptions")
    expect(legacyOptions({}, "reading-time")).toEqual({ wpm: 200, speakingWpm: 130 })
    expect(legacyOptions({ wpm: "250", speakingWpm: "150" }, "reading-time")).toEqual({
      wpm: 250,
      speakingWpm: 150,
    })
    expect(legacyOptions({ wpm: "0", speakingWpm: "9999" }, "reading-time")).toEqual({
      wpm: 50,
      speakingWpm: 500,
    })
    expect(legacyOptions({ wpm: "fast", speakingWpm: "slow" }, "reading-time")).toEqual({
      wpm: 200,
      speakingWpm: 130,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "reading-time",
      name: "Reading Time",
      category: "text",
      alsoIn: ["social"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.wpm).toMatchObject({ type: "number", default: 200, min: 50, max: 1000 })
    expect(meta.fields.speakingWpm).toMatchObject({
      type: "number",
      default: 130,
      min: 50,
      max: 500,
    })
  })
})
