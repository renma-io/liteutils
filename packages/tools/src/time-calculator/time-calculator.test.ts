import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { formatDuration, parseClock, parseDuration } from "./time.ts"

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

describe("time-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("2:15:00")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Total time",
      value: "2:15:00",
      caption: "1:30:00 + 0:45:00",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Decimal hours", value: "2.25" },
      { label: "Decimal minutes", value: "135" },
      { label: "Total seconds", value: "8,100" },
      { label: "Days", value: "0.09375" },
    ])
    expect(tableOf(result.blocks).rows).toContainEqual(["Seconds", "8,100"])
  })

  it("adds and subtracts durations, including a negative result", () => {
    expect(
      computeWith(definition, { a: "1:30:00", b: "0:45:00", operation: "subtract" }).primaryText,
    ).toBe("0:45:00")
    expect(
      computeWith(definition, { a: "0:45:00", b: "1:30:00", operation: "subtract" }).primaryText,
    ).toBe("-0:45:00")
    expect(computeWith(definition, { a: "90m", b: "45s" }).primaryText).toBe("1:30:45")
    expect(computeWith(definition, { a: "1h 30m", b: "15m" }).primaryText).toBe("1:45:00")
  })

  it("finds the time between two clock times", () => {
    const day = computeWith(definition, { mode: "between", a: "09:00", end: "17:30" })
    expect(day.primaryText).toBe("8:30:00")
    expect(metricOf(day.blocks)).toMatchObject({ label: "Elapsed time", value: "8:30:00" })
    expect(statsOf(day.blocks).items[0]).toEqual({ label: "Decimal hours", value: "8.5" })

    const overnight = computeWith(definition, {
      mode: "between",
      a: "23:30",
      end: "01:00",
      overnight: true,
    })
    expect(overnight.primaryText).toBe("1:30:00")
    expect(metricOf(overnight.blocks).caption).toBe("23:30:00 → 01:00:00 (overnight)")

    expect(computeWith(definition, { mode: "between", a: "09:00", end: "09:00" }).primaryText).toBe(
      "0:00:00",
    )
  })

  it("converts decimal hours to a clock duration", () => {
    const result = computeWith(definition, { mode: "decimal", decimalHours: 2.5 })
    expect(result.primaryText).toBe("2:30:00")
    expect(metricOf(result.blocks)).toMatchObject({ label: "Clock time", value: "2:30:00" })
    expect(computeWith(definition, { mode: "decimal", decimalHours: 0.1 }).primaryText).toBe(
      "0:06:00",
    )
  })

  it("parses supported forms and formats a rounded duration", () => {
    expect(parseDuration("1:30")).toBe(5400)
    expect(parseDuration("90m")).toBe(5400)
    expect(parseDuration("1h 30m 15s")).toBe(5415)
    expect(parseDuration("-0:45")).toBe(-2700)
    expect(parseClock("9:05")).toBe(32700)
    expect(formatDuration(9000)).toBe("2:30:00")
    expect(formatDuration(-2700)).toBe("-0:45:00")
    expect(formatDuration(59.7)).toBe("0:01:00")
  })

  it("returns a notice for bad formats, a missing overnight toggle or too large a time", () => {
    for (const input of [
      { mode: "sum" as const, a: "1:90", b: "0:45", operation: "add" as const },
      { mode: "sum" as const, a: "abc", b: "0:45", operation: "add" as const },
      { mode: "sum" as const, a: "9999999:00", b: "0:00", operation: "add" as const },
      {
        mode: "between" as const,
        a: "23:30",
        end: "01:00",
        overnight: false,
        b: "",
        operation: "add" as const,
      },
      {
        mode: "between" as const,
        a: "24:00",
        end: "01:00",
        overnight: true,
        b: "",
        operation: "add" as const,
      },
    ]) {
      const result = computeWith(definition, input)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the times.",
      })
    }
    const negativeDecimal = definition.compute(
      {
        mode: "decimal",
        a: "1:30:00",
        b: "0:45:00",
        operation: "add",
        end: "17:30",
        overnight: false,
        decimalHours: -1,
      },
      {
        now: new Date(),
        random: () => 0.5,
        presetSlug: "time-calculator",
        locale: "en-US",
      },
    )
    expect(negativeDecimal.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the times.",
    })
  })

  it("ships the time preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "time-calculator",
      name: "Time Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.a).toMatchObject({ type: "text", default: "1:30:00" })
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "sum" })
  })
})
