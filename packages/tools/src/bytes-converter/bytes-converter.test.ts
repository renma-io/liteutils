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

const rowFor = (table: TableBlock, label: string): string =>
  table.rows.find((row) => row[0] === label)?.[1] ?? ""

describe("bytes-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("1,048,576 B")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Bytes",
      value: "1,048,576 B",
      caption: "1 MiB",
    })
  })

  it("converts decimal and binary units", () => {
    const result = computeWith(definition, { value: 1, unit: "GB" })
    expect(result.primaryText).toBe("1,000,000,000 B")
    const table = tableOf(result.blocks)
    expect(rowFor(table, "Megabytes (decimal)")).toBe("1,000 MB")
    expect(rowFor(table, "Mebibytes (binary)")).toBe("953.674316 MiB")
    expect(rowFor(table, "Gibibytes (binary)")).toBe("0.931323 GiB")
    expect(rowFor(table, "Kibibytes (binary)")).toBe("976,562.5 KiB")

    const binary = computeWith(definition, { value: 1, unit: "GiB" })
    expect(binary.primaryText ?? "").toBe("1,073,741,824 B")
    expect(rowFor(tableOf(binary.blocks), "Gigabytes (decimal)")).toBe("1.073742 GB")
  })

  it("handles zero and fractional amounts", () => {
    const zero = computeWith(definition, { value: 0, unit: "TB" })
    expect(zero.primaryText).toBe("0 B")
    expect(tableOf(zero.blocks).rows.every((row) => (row[1] ?? "").startsWith("0 "))).toBe(true)

    const fractional = computeWith(definition, { value: 1.5, unit: "MB" })
    expect(fractional.primaryText).toBe("1,500,000 B")
    expect(metricOf(fractional.blocks).caption).toBe("1.5 MB")
  })

  it("handles a very large size without a non-finite result", () => {
    const result = computeWith(definition, { value: 1_000_000_000_000_000, unit: "TB" })
    const primary = result.primaryText ?? ""
    expect(primary.endsWith(" B")).toBe(true)
    expect(primary).not.toContain("Infinity")
    expect(primary).not.toContain("NaN")
  })

  it("returns a notice for negative, non-finite or overflowing input", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "bytes-converter",
      locale: "en-US",
    }
    for (const value of [-1, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_VALUE]) {
      const result = definition.compute({ value, unit: "TB" }, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the size.",
      })
    }
  })

  it("ships the converter preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "bytes-converter",
      name: "Bytes Converter",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.value).toMatchObject({ type: "number", default: 1 })
    expect(meta.fields.unit).toMatchObject({ type: "choice", default: "MiB" })
  })
})
