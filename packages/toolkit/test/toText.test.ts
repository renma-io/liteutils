import { describe, expect, it } from "vitest"
import { B } from "../src/blocks.ts"
import { toText } from "../src/toText.ts"

describe("toText", () => {
  it("prefers primaryText over every block", () => {
    expect(
      toText({ primaryText: "the answer", blocks: [B.metric("Balance", "$10"), B.text("other")] }),
    ).toBe("the answer")
  })

  it("renders a metric block", () => {
    expect(toText({ blocks: [B.metric("Balance", "$10")] })).toBe("Balance: $10")
    expect(toText({ blocks: [B.metric("Balance", "$10", { caption: "after tax" })] })).toBe(
      "Balance: $10\nafter tax",
    )
    expect(toText({ blocks: [B.metric("Balance", "$10", { caption: "" })] })).toBe("Balance: $10")
  })

  it("renders a stats block", () => {
    expect(
      toText({
        blocks: [
          B.stats([
            ["Paid in", "$1,000"],
            ["Interest", "$28", { caption: "at 5%" }],
            ["Fees", "$0", { caption: "" }],
          ]),
        ],
      }),
    ).toBe("Paid in: $1,000\nInterest: $28 (at 5%)\nFees: $0")
  })

  it("renders a table block as tab-separated rows", () => {
    expect(
      toText({
        blocks: [
          B.table(
            ["Year", { label: "Balance", align: "end" }],
            [
              ["Y1", "$100"],
              ["Y2", "$110"],
            ],
          ),
        ],
      }),
    ).toBe("Year\tBalance\nY1\t$100\nY2\t$110")
  })

  it("renders a chart block as its title and data table", () => {
    expect(
      toText({
        blocks: [
          B.chart({
            title: "Growth",
            type: "line",
            categories: ["Y1", "Y2"],
            series: [
              { label: "Paid", values: [1, 2] },
              { label: "Interest", values: [3] },
            ],
            format: "currency",
          }),
        ],
      }),
    ).toBe("Growth\n\n\tPaid\tInterest\nY1\t1\t3\nY2\t2\t")
  })

  it("renders a code block as its code", () => {
    expect(toText({ blocks: [B.code("json", '{\n  "a": 1\n}', { fileName: "a.json" })] })).toBe(
      '{\n  "a": 1\n}',
    )
  })

  it("renders a text block as its text", () => {
    expect(toText({ blocks: [B.text("first\nsecond", { fileName: "notes.txt" })] })).toBe(
      "first\nsecond",
    )
  })

  it("renders a diff block with one marker per line", () => {
    expect(
      toText({
        blocks: [
          B.diff([
            { op: "del", text: "old" },
            { op: "add", text: "new" },
            { op: "same", text: "unchanged" },
          ]),
        ],
      }),
    ).toBe("- old\n+ new\n  unchanged")
  })

  it("renders a json block as pretty-printed JSON", () => {
    const value = { a: 1, b: [true, null] }
    expect(toText({ blocks: [B.json(value)] })).toBe(JSON.stringify(value, null, 2))
    expect(toText({ blocks: [B.json(undefined)] })).toBe("undefined")
  })

  it("renders a swatches block", () => {
    expect(
      toText({
        blocks: [B.swatches(["#fff", { value: "#000", label: "Ink" }, { value: "#f00" }])],
      }),
    ).toBe("#fff\nInk: #000\n#f00")
  })

  it("renders a list block", () => {
    expect(
      toText({
        blocks: [B.list(["One", { primary: "Two", secondary: "second" }, { primary: "Three" }])],
      }),
    ).toBe("One\nTwo — second\nThree")
  })

  it("renders an svg block as its markup", () => {
    expect(toText({ blocks: [B.svg("<svg><rect/></svg>", "A square")] })).toBe("<svg><rect/></svg>")
  })

  it("renders an html block as its markup", () => {
    expect(toText({ blocks: [B.html("<p>hi</p>")] })).toBe("<p>hi</p>")
  })

  it("renders a file block as its name", () => {
    expect(toText({ blocks: [B.file("report.pdf", "application/pdf", new Blob(["pdf"]))] })).toBe(
      "report.pdf",
    )
  })

  it("renders a notice block", () => {
    expect(toText({ blocks: [B.notice("warn", "Heads up")] })).toBe("Heads up")
    expect(toText({ blocks: [B.notice("error", "Invalid JSON", "Line 2 has a comma.")] })).toBe(
      "Invalid JSON\nLine 2 has a comma.",
    )
    expect(toText({ blocks: [B.notice("info", "Empty body", "")] })).toBe("Empty body")
  })

  it("joins blocks with a blank line and drops empty renderings", () => {
    expect(
      toText({
        blocks: [
          B.text(""),
          B.metric("One", "1"),
          B.code("text", ""),
          B.text("Two", { fileName: "two.txt" }),
        ],
      }),
    ).toBe("One: 1\n\nTwo")
  })

  it("returns an empty string for a result with no blocks", () => {
    expect(toText({ blocks: [] })).toBe("")
  })
})
