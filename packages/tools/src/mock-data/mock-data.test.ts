import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { csvCell, renderMockData, toCsv } from "./generate.ts"

const firstRow = (text: string): string => text.split("\n")[1] ?? ""

describe("mock-data", () => {
  it("covers the three inventory rows with the exact names and locked formats", () => {
    expect(meta.id).toBe("mock-data")
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("text")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "mock-csv",
      "mock-data-generator",
      "mock-json",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Mock CSV Generator",
      "Mock Data Generator",
      "Mock JSON Generator",
    ])
    expect(meta.presets[0]?.locked?.format).toBe("csv")
    expect(meta.presets[2]?.locked?.format).toBe("json")
    expect(meta.presets[0]?.category).toBe("data")
    expect(meta.presets[2]?.category).toBe("developer")
  })

  it("renders a first code block for every preset", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(3)
    for (const result of results) {
      expect(result.blocks[0]?.kind).toBe("code")
      expect(result.primaryText?.length ?? 0).toBeGreaterThan(0)
    }
    expect(results[0]?.blocks[0]).toMatchObject({ kind: "code", language: "csv" })
    expect(results[2]?.blocks[0]).toMatchObject({ kind: "code", language: "json" })
  })

  it("reproduces a known CSV row from the seed", () => {
    const result = computeWith(definition, {
      format: "csv",
      dataset: "people",
      rows: 3,
      seed: "liteutils",
      columns: "",
    })
    const lines = result.primaryText?.split("\n") ?? []
    expect(lines[0]).toBe("id,name,email,company,city,country,joined")
    expect(lines[1]).toBe(
      "1,Hedy Allen,hedy.allen@example.com,Evergreen Studio,Hampton,United States,2018-03-17",
    )
    expect(lines).toHaveLength(4)
  })

  it("returns the same rows for the same seed and different rows for another seed", () => {
    const one = renderMockData({
      format: "csv",
      dataset: "products",
      rows: 5,
      seed: "fixture",
      columns: "",
    })
    const two = renderMockData({
      format: "csv",
      dataset: "products",
      rows: 5,
      seed: "fixture",
      columns: "",
    })
    const other = renderMockData({
      format: "csv",
      dataset: "products",
      rows: 5,
      seed: "fixture-2",
      columns: "",
    })
    expect(one.text).toBe(two.text)
    expect(other.text).not.toBe(one.text)
  })

  it("parses as a JSON array and keeps the requested columns", () => {
    const result = computeWith(definition, {
      format: "json",
      dataset: "orders",
      rows: 4,
      seed: "api",
      columns: "customer,total,status",
    })
    const parsed = JSON.parse(result.primaryText ?? "[]") as ReadonlyArray<Record<string, string>>
    expect(parsed).toHaveLength(4)
    expect(Object.keys(parsed[0] ?? {})).toEqual(["customer", "total", "status"])
    expect(parsed[0]?.["total"]).toMatch(/^\d+\.\d{2}$/u)
  })

  it("quotes CSV cells with commas, quotes and line breaks", () => {
    expect(csvCell("plain")).toBe("plain")
    expect(csvCell("a,b")).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell("two\nlines")).toBe('"two\nlines"')
    expect(toCsv({ columns: ["a", "b"], rows: [["x,y", 'q"z']], ignored: [] })).toBe(
      'a,b\n"x,y","q""z"',
    )
  })

  it("reports unknown columns and still generates the known ones", () => {
    const result = computeWith(definition, {
      format: "csv",
      dataset: "people",
      rows: 2,
      seed: "columns",
      columns: "name,shoeSize,email",
    })
    expect(result.primaryText?.split("\n")[0]).toBe("name,email")
    expect(result.blocks.some((block) => block.kind === "notice" && block.tone === "warn")).toBe(
      true,
    )
    expect(firstRow(result.primaryText ?? "")).toContain("@example.com")
  })

  it("handles one row and the 500-row ceiling", () => {
    const one = computeWith(definition, {
      format: "csv",
      dataset: "people",
      rows: 1,
      seed: "one",
      columns: "",
    })
    expect(one.primaryText?.split("\n")).toHaveLength(2)
    const many = renderMockData({
      format: "csv",
      dataset: "people",
      rows: 500,
      seed: "many",
      columns: "id,name",
    })
    expect(many.table.rows).toHaveLength(500)
    expect(many.text.split("\n")).toHaveLength(501)
  })

  it("keeps the copy original and inside the catalog rules", () => {
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })
})
