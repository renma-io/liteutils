import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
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

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

describe("calorie-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "Daily calories",
      value: "2,556 kcal",
      caption: "Moderately active · maintain",
    })
    expect(result.primaryText).toBe("2,556 kcal")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Sedentary", "1.2×", "1,979 kcal"],
      ["Lightly active", "1.375×", "2,267 kcal"],
      ["Moderately active", "1.55×", "2,556 kcal"],
      ["Very active", "1.725×", "2,844 kcal"],
      ["Extra active", "1.9×", "3,133 kcal"],
    ])
  })

  it("computes known Mifflin-St Jeor values for both sexes", () => {
    const male = computeWith(definition, {
      sex: "male",
      age: 30,
      weightKg: 70,
      heightCm: 175,
      activity: "moderate",
    })
    expect(statsOf(male.blocks).items[0]).toEqual({ label: "BMR at rest", value: "1,649 kcal" })
    expect(statsOf(male.blocks).items[2]).toEqual({ label: "Mild loss", value: "2,306 kcal" })
    expect(statsOf(male.blocks).items[3]).toEqual({ label: "Mild gain", value: "2,806 kcal" })

    const female = computeWith(definition, { sex: "female" })
    expect(female.primaryText).toBe("2,298 kcal")
    expect(statsOf(female.blocks).items[0]).toEqual({ label: "BMR at rest", value: "1,483 kcal" })
  })

  it("converts imperial measurements and uses the chosen activity factor", () => {
    const imperial = computeWith(definition, { units: "imperial" })
    expect(imperial.primaryText).toBe("2,556 kcal")
    expect(statsOf(imperial.blocks).items[4]).toEqual({
      label: "Units used",
      value: "154 lb · 69 in",
    })

    const sedentary = computeWith(definition, { activity: "sedentary" })
    expect(metricOf(sedentary.blocks).caption).toBe("Sedentary · maintain")
    expect(metricOf(sedentary.blocks).value).toBe("1,979 kcal")
  })

  it("returns a notice for impossible measurements or a non-finite value", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "calorie-calculator",
      locale: "en-US",
    }
    const base = {
      sex: "male" as const,
      age: 30,
      units: "metric" as const,
      weightKg: 70,
      heightCm: 175,
      weightLb: 154,
      heightIn: 69,
      activity: "moderate" as const,
    }
    for (const input of [
      { ...base, age: 12 },
      { ...base, age: 121 },
      { ...base, weightKg: 0 },
      { ...base, heightCm: -175 },
      { ...base, weightKg: Number.NaN },
      { ...base, heightCm: Number.POSITIVE_INFINITY },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the measurements.",
      })
    }
  })

  it("ships the TDEE preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "calorie-calculator",
      name: "Calorie Calculator (TDEE)",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.weightKg).toMatchObject({
      type: "number",
      default: 70,
      visibleWhen: { field: "units", is: ["metric"] },
    })
    expect(meta.fields.activity).toMatchObject({ type: "choice", default: "moderate" })
  })
})
