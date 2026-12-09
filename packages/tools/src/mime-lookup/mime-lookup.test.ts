import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { MIME_ENTRIES, charsetOf, isCompressible, lookupMime } from "./mime.ts"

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

describe("mime-lookup", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "MIME type",
      value: "image/png",
    })
    expect(result.primaryText).toContain("png → image/png")
  })

  it("looks up an extension and a MIME type", () => {
    expect(lookupMime("jpg").exact?.mime).toBe("image/jpeg")
    expect(lookupMime("jpg").extensions).toEqual(["jpg", "jpeg"])
    expect(lookupMime(".PNG").exact?.mime).toBe("image/png")
    expect(lookupMime("image/jpeg").exact?.ext).toBe("jpg")
    expect(lookupMime("image/jpeg").extensions).toEqual(["jpg", "jpeg"])
    expect(lookupMime("application/json").extensions).toEqual(["json", "map"])
  })

  it("reports charset and compression facts", () => {
    expect(charsetOf("text/css")).toBe("UTF-8 text")
    expect(charsetOf("image/png")).toBe("Binary")
    expect(isCompressible("text/html")).toBe(true)
    expect(isCompressible("image/png")).toBe(false)
    expect(MIME_ENTRIES.length).toBeGreaterThan(60)
    expect(MIME_ENTRIES.every((entry) => entry.mime.includes("/"))).toBe(true)
  })

  it("lists partial matches and returns a notice for a miss", () => {
    const font = computeWith(definition, { query: "font" })
    expect(metricOf(font.blocks).label).toBe("Matches")
    expect(tableOf(font.blocks).rows.length).toBeGreaterThanOrEqual(4)
    const miss = computeWith(definition, { query: "definitely-not-a-type" })
    expect(miss.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "No MIME type matches that value.",
    })
  })

  it("shows all entries for an empty query", () => {
    const all = computeWith(definition, { query: "" })
    expect(metricOf(all.blocks).value).toBe(String(MIME_ENTRIES.length))
    expect(tableOf(all.blocks).rows).toHaveLength(MIME_ENTRIES.length)
  })

  it("ships the lookup preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "mime-lookup",
      name: "MIME Type Lookup",
      category: "developer",
      alsoIn: ["files"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.query).toMatchObject({ type: "text", default: "png" })
  })
})
