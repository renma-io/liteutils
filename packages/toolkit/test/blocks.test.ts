import { describe, expect, it } from "vitest"
import { B } from "../src/blocks.ts"

describe("B block constructors", () => {
  it("builds a metric block", () => {
    expect(B.metric("Balance", "$1,000", { caption: "after tax", tone: "good" })).toEqual({
      kind: "metric",
      label: "Balance",
      value: "$1,000",
      caption: "after tax",
      tone: "good",
    })
    expect(B.metric("Balance", "$1,000")).toEqual({
      kind: "metric",
      label: "Balance",
      value: "$1,000",
    })
  })

  it("builds a stats block from tuples, stat items and shared options", () => {
    expect(
      B.stats(
        [
          ["Paid in", "$1,000"],
          ["Interest", "$28", { caption: "at 5%" }],
          { label: "Rate", value: "5%", tone: "good" },
        ],
        { tone: "neutral" },
      ),
    ).toEqual({
      kind: "stats",
      items: [
        { label: "Paid in", value: "$1,000", tone: "neutral" },
        { label: "Interest", value: "$28", caption: "at 5%", tone: "neutral" },
        { label: "Rate", value: "5%", tone: "neutral" },
      ],
    })
  })

  it("builds a table block with string or object columns", () => {
    expect(
      B.table(
        ["Year", { label: "Balance", align: "end" }],
        [
          ["Y1", "$100"],
          ["Y2", "$110"],
        ],
        { title: "Growth", csvName: "growth.csv" },
      ),
    ).toEqual({
      kind: "table",
      title: "Growth",
      columns: [{ label: "Year" }, { label: "Balance", align: "end" }],
      rows: [
        ["Y1", "$100"],
        ["Y2", "$110"],
      ],
      csvName: "growth.csv",
    })
  })

  it("builds a chart block", () => {
    expect(
      B.chart({
        title: "Growth",
        type: "line",
        categories: ["Y1", "Y2"],
        series: [{ label: "Balance", values: [100, 110] }],
        format: "currency",
        currency: "USD",
      }),
    ).toEqual({
      kind: "chart",
      title: "Growth",
      type: "line",
      categories: ["Y1", "Y2"],
      series: [{ label: "Balance", values: [100, 110] }],
      format: "currency",
      currency: "USD",
    })
  })

  it("builds a code block", () => {
    expect(B.code("json", '{"a":1}', { fileName: "a.json" })).toEqual({
      kind: "code",
      language: "json",
      code: '{"a":1}',
      fileName: "a.json",
    })
    expect(B.code("text", "hello")).toEqual({ kind: "code", language: "text", code: "hello" })
  })

  it("builds a text block", () => {
    expect(B.text("hello", { mono: true, fileName: "a.txt" })).toEqual({
      kind: "text",
      text: "hello",
      mono: true,
      fileName: "a.txt",
    })
    expect(B.text("hello")).toEqual({ kind: "text", text: "hello" })
  })

  it("builds a diff block", () => {
    expect(
      B.diff([
        { op: "del", text: "old" },
        { op: "add", text: "new" },
        { op: "same", text: "unchanged" },
      ]),
    ).toEqual({
      kind: "diff",
      lines: [
        { op: "del", text: "old" },
        { op: "add", text: "new" },
        { op: "same", text: "unchanged" },
      ],
    })
  })

  it("builds a json block", () => {
    const value = { nested: [1, true, null] }
    expect(B.json(value)).toEqual({ kind: "json", value })
    expect(B.json(undefined)).toEqual({ kind: "json", value: undefined })
  })

  it("builds a swatches block from strings or swatches", () => {
    expect(B.swatches(["#fff", { value: "#000", label: "Ink" }])).toEqual({
      kind: "swatches",
      colors: [{ value: "#fff" }, { value: "#000", label: "Ink" }],
    })
  })

  it("builds a list block from strings or list items", () => {
    expect(B.list(["One", { primary: "Two", secondary: "second", copy: "Two" }])).toEqual({
      kind: "list",
      items: [{ primary: "One" }, { primary: "Two", secondary: "second", copy: "Two" }],
    })
  })

  it("builds an svg block", () => {
    expect(B.svg("<svg/>", "A square", { fileName: "square.svg" })).toEqual({
      kind: "svg",
      svg: "<svg/>",
      alt: "A square",
      fileName: "square.svg",
    })
  })

  it("builds a sanitized html block", () => {
    expect(B.html("<p>hi</p>")).toEqual({ kind: "html", html: "<p>hi</p>", sanitized: true })
    expect(B.html("<p>hi</p>", { allowScripts: true })).toEqual({
      kind: "html",
      html: "<p>hi</p>",
      sanitized: true,
      allowScripts: true,
    })
  })

  it("builds a file block", () => {
    const data = new Blob(["hello"], { type: "text/plain" })
    const block = B.file("hello.txt", "text/plain", data, { caption: "Greeting" })

    expect(block).toEqual({
      kind: "file",
      name: "hello.txt",
      mime: "text/plain",
      data,
      caption: "Greeting",
    })
    expect(block.data).toBe(data)
  })

  it("builds a notice block with and without a body", () => {
    expect(B.notice("info", "Heads up")).toEqual({
      kind: "notice",
      tone: "info",
      title: "Heads up",
    })
    expect(B.notice("error", "Invalid JSON", "Line 2 has a trailing comma.")).toEqual({
      kind: "notice",
      tone: "error",
      title: "Invalid JSON",
      body: "Line 2 has a trailing comma.",
    })
  })

  it("covers every block constructor", () => {
    expect(Object.keys(B).toSorted()).toEqual([
      "chart",
      "code",
      "diff",
      "file",
      "html",
      "json",
      "list",
      "metric",
      "notice",
      "stats",
      "svg",
      "swatches",
      "table",
      "text",
    ])
  })
})
