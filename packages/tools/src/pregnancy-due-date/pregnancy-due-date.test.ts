import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "pregnancy-due-date",
  locale: "en-US",
} as const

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

describe("pregnancy-due-date", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Due date: 2026-10-08 (Thursday)")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Due date",
      value: "2026-10-08",
      caption: "Thursday · LMP + 280 days",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Method", value: "Naegele rule — LMP + 280 days" },
      { label: "Estimated conception", value: "2026-01-15" },
      { label: "First trimester", value: "2026-01-01 → 2026-04-08" },
      { label: "Second trimester", value: "2026-04-09 → 2026-07-15" },
      { label: "Third trimester", value: "2026-07-16 → 2026-10-08" },
      { label: "Full-term window", value: "2026-09-17 → 2026-10-22" },
    ])
  })

  it("uses a conception date by shifting back to an estimated LMP", () => {
    const result = computeWith(definition, { method: "conception", date: "2026-01-15" })
    expect(result.primaryText).toBe("Due date: 2026-10-08 (Thursday)")
    expect(metricOf(result.blocks).caption).toBe("Thursday · conception + 266 days")
    expect(statsOf(result.blocks).items.slice(0, 2)).toEqual([
      { label: "Method", value: "Conception date + 266 days (estimated LMP + 280 days)" },
      { label: "Estimated LMP", value: "2026-01-01" },
    ])
  })

  it("handles a different LMP date and a today date field", () => {
    const lmp = computeWith(definition, { date: "2026-02-01" })
    expect(lmp.primaryText).toBe("Due date: 2026-11-08 (Sunday)")

    const today = computeWith(definition, { date: "today" }, { now: new Date(2026, 11, 6) })
    expect(today.primaryText).toBe("Due date: 2027-09-12 (Sunday)")
  })

  it("returns a notice for an impossible calendar date or one outside the range", () => {
    const february30 = definition.compute({ method: "lmp", date: "2026-02-30" }, context)
    expect(february30.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the date.",
    })
    expect(february30.primaryText).toBeUndefined()

    const tooOld = definition.compute({ method: "lmp", date: "1899-12-31" }, context)
    expect(tooOld.blocks[0]).toMatchObject({
      kind: "notice",
      title: "Check the date.",
    })

    const blank = definition.compute({ method: "lmp", date: "" }, context)
    expect(blank.blocks[0]).toMatchObject({
      kind: "notice",
      title: "Check the date.",
    })
  })

  it("maps every legacy option and falls back on a malformed date", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("pregnancy-due-date has no legacyOptions")

    expect(legacyOptions({}, "pregnancy-due-date")).toEqual({
      method: "lmp",
      date: "2026-01-01",
    })
    expect(
      legacyOptions({ method: "conception", date: " 2026-01-15 " }, "pregnancy-due-date"),
    ).toEqual({ method: "conception", date: "2026-01-15" })
    expect(legacyOptions({ method: "bogus", date: "next spring" }, "pregnancy-due-date")).toEqual({
      method: "lmp",
      date: "2026-01-01",
    })
  })

  it("ships the contract preset with a real date field and complete copy", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "pregnancy-due-date",
      name: "Pregnancy Due Date Calculator",
      category: "health",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.method).toMatchObject({ type: "choice", default: "lmp" })
    expect(meta.fields.date).toMatchObject({ type: "date", default: "2026-01-01" })
  })
})
