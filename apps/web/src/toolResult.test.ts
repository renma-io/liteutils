import { describe, expect, it } from "vitest"
import {
  looksLikeDiff,
  parseColors,
  parseJson,
  parseStats,
  parseTable,
  primaryMetric,
} from "./toolResult.ts"

describe("parseStats", () => {
  it("reads colon and aligned receipts", () => {
    const stats = parseStats(
      [
        "Loan Ledger",
        "$300,000.00 at 6% for 30 years",
        "",
        "Monthly payment: $1,798.65",
        "Total interest: $347,514.57",
        "HEX     #F4A261",
      ].join("\n"),
    )
    expect(stats).toEqual([
      { label: "Monthly payment", value: "$1,798.65" },
      { label: "Total interest", value: "$347,514.57" },
      { label: "HEX", value: "#F4A261" },
    ])
  })

  it("does not mistake JSON or HTML for stats", () => {
    const json = ['{', '  "name": "Ada",', '  "age": 36', '}'].join("\n")
    expect(parseStats(json)).toEqual([])
    expect(parseStats("<h1>Title</h1>")).toEqual([])
  })
})

describe("parseTable", () => {
  it("reads an aligned table", () => {
    const table = parseTable(
      ["Name    Age    City", "Ada     36     London", "Grace   45     New York", "Linus   54     Portland"].join(
        "\n",
      ),
    )
    expect(table?.header).toEqual(["Name", "Age", "City"])
    expect(table?.rows).toHaveLength(3)
    expect(table?.rows[0]).toEqual(["Ada", "36", "London"])
  })

  it("reads a markdown table without the separator row", () => {
    const table = parseTable(
      ["| Key | Value |", "| --- | --- |", "| a | 1 |", "| b | 2 |"].join("\n"),
    )
    expect(table?.header).toEqual(["Key", "Value"])
    expect(table?.rows).toEqual([
      ["a", "1"],
      ["b", "2"],
    ])
  })

  it("returns undefined for a receipt", () => {
    expect(parseTable("Monthly payment: $1,798.65\nTotal interest: $1")).toBeUndefined()
  })
})

describe("parseColors", () => {
  it("finds hex, rgb and hsl values once", () => {
    expect(
      parseColors("#F4A261 and rgb(244, 162, 97), again #f4a261, hsl(27 89% 67%)"),
    ).toEqual(["#F4A261", "rgb(244, 162, 97)", "hsl(27 89% 67%)"])
  })
})

describe("looksLikeDiff", () => {
  it("recognizes a diff", () => {
    expect(looksLikeDiff("- old line\n+ new line")).toBe(true)
    expect(looksLikeDiff("just a receipt: 12")).toBe(false)
  })
})

describe("parseJson", () => {
  it("parses a whole JSON receipt", () => {
    expect(parseJson('{"a": 1}')).toEqual({ value: { a: 1 } })
    expect(parseJson("[1, 2]")).toEqual({ value: [1, 2] })
    expect(parseJson("{not json}")).toBeUndefined()
    expect(parseJson("plain text")).toBeUndefined()
  })
})

describe("primaryMetric", () => {
  it("prefers the answer-shaped stat", () => {
    const stats = parseStats("Files: 2\nMonthly payment: $1,798.65\nTotal interest: $1")
    expect(primaryMetric(stats)?.label).toBe("Monthly payment")
  })
})
