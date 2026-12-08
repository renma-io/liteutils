import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { STATUSES, familyName, familyOf, lookupStatuses } from "./statuses.ts"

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

describe("http-status", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Status",
      value: "404 Not Found",
      caption: "4xx · Client error",
      tone: "warn",
    })
    expect(result.primaryText).toContain("RFC 9110")
  })

  it("finds a code, a class and a name fragment", () => {
    expect(lookupStatuses("200", "any").map((entry) => entry.name)).toEqual(["OK"])
    expect(lookupStatuses("teapot", "any").map((entry) => entry.code)).toEqual([418])
    expect(lookupStatuses("5xx", "any").every((entry) => entry.code >= 500)).toBe(true)
    expect(lookupStatuses("redirect", "any").length).toBeGreaterThanOrEqual(2)
    expect(lookupStatuses("", "any")).toHaveLength(STATUSES.length)
    expect(lookupStatuses("404", "5xx")).toEqual([])
  })

  it("classifies the table and names every class", () => {
    expect(familyOf(100)).toBe("1xx")
    expect(familyOf(204)).toBe("2xx")
    expect(familyOf(301)).toBe("3xx")
    expect(familyOf(404)).toBe("4xx")
    expect(familyOf(503)).toBe("5xx")
    expect(familyName("4xx")).toBe("Client error")
    expect(STATUSES.length).toBeGreaterThan(50)
    expect(STATUSES.every((entry) => entry.description.length > 20)).toBe(true)
    expect(STATUSES.every((entry) => entry.rfc.startsWith("RFC "))).toBe(true)
  })

  it("shows a matching table when more than one code fits", () => {
    const result = computeWith(definition, { query: "timeout" })
    expect(metricOf(result.blocks)).toMatchObject({ label: "Matches" })
    expect(tableOf(result.blocks).rows.length).toBeGreaterThanOrEqual(2)
    expect(result.primaryText).toContain("408 Request Timeout")
  })

  it("returns a notice for an unknown code or a filtered-out class", () => {
    const unknown = computeWith(definition, { query: "999" })
    expect(unknown.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "No status code matches that search.",
    })
    const filtered = computeWith(definition, { query: "404", family: "5xx" })
    expect(filtered.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "No status code matches that search.",
    })
  })

  it("ships the reference preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "http-status",
      name: "HTTP Status Codes",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.query).toMatchObject({ type: "text", default: "404" })
  })
})
