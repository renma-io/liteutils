import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { describeCron, formatRun, nextRuns, parseCron } from "./cron.ts"

const parse = (expression: string) => {
  const result = parseCron(expression)
  if (!result.ok) throw new Error(result.message)
  return result.schedule
}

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

const NOW = new Date("2026-12-09T12:34:00.000Z")

describe("cron-helper", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition, { now: NOW })
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(metricOf(result.blocks).value).toBe("At 09:00 on Monday through Friday")
    expect(tableOf(result.blocks).rows).toHaveLength(5)
    expect(result.primaryText).toContain("At 09:00 on Monday through Friday")
  })

  it("finds the next weekday runs in UTC", () => {
    const runs = nextRuns(parse("0 9 * * 1-5"), NOW, "utc", 5)
    expect(runs.map((run) => run.toISOString())).toEqual([
      "2026-12-10T09:00:00.000Z",
      "2026-12-11T09:00:00.000Z",
      "2026-12-14T09:00:00.000Z",
      "2026-12-15T09:00:00.000Z",
      "2026-12-16T09:00:00.000Z",
    ])
    expect(formatRun(runs[0] ?? NOW, "utc")).toContain("10 Dec 2026")
  })

  it("describes steps, ranges and named fields", () => {
    expect(describeCron(parse("*/15 9-17 * * *"))).toBe("Every 15 minutes during hours 09–17")
    expect(describeCron(parse("0 0 1 JAN MON"))).toBe("At 00:00 on day 1 or Monday in January")
    expect(describeCron(parse("* * * * *"))).toBe("Every minute")
    expect(describeCron(parse("30 6 * * SUN"))).toBe("At 06:30 on Sunday")
    expect(parse("0 0 1 JAN MON").month.has(1)).toBe(true)
    expect(parse("0 0 * * 7").dayOfWeek.has(0)).toBe(true)
  })

  it("lists the next quarter-hour run after the current minute", () => {
    const runs = nextRuns(parse("*/15 9-17 * * *"), NOW, "utc", 5)
    expect(runs.map((run) => run.toISOString())).toEqual([
      "2026-12-09T12:45:00.000Z",
      "2026-12-09T13:00:00.000Z",
      "2026-12-09T13:15:00.000Z",
      "2026-12-09T13:30:00.000Z",
      "2026-12-09T13:45:00.000Z",
    ])
  })

  it("combines a restricted day-of-month and day-of-week with OR", () => {
    const runs = nextRuns(parse("0 0 1 * MON"), new Date("2026-12-01T12:00:00.000Z"), "utc", 4)
    expect(runs.map((run) => run.toISOString())).toEqual([
      "2026-12-07T00:00:00.000Z",
      "2026-12-14T00:00:00.000Z",
      "2026-12-21T00:00:00.000Z",
      "2026-12-28T00:00:00.000Z",
    ])
  })

  it("returns a notice for bad expressions and impossible dates", () => {
    for (const expression of [
      "0 9 * *",
      "99 * * * *",
      "0 9 * * 1-2-3",
      "*/0 * * * *",
      "0 0 31 2 *",
    ]) {
      const result = computeWith(definition, { expression }, { now: NOW })
      expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    }
    const impossible = runPresetDefaults(definition, { now: NOW })[0]
    expect(impossible?.blocks[0]).toMatchObject({ kind: "metric" })
  })

  it("ships the helper preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "cron-helper",
      name: "Cron Expression Helper",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.nondeterministic).toBe(true)
    expect(meta.fields.expression).toMatchObject({ type: "text", default: "0 9 * * 1-5" })
  })
})
