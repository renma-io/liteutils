import { describe, expect, expectTypeOf, it } from "vitest"
import { F, decodeValues } from "../src/fields.ts"
import type { FieldIssue, Fields, ValuesOf } from "../src/fields.ts"

const issueFor = (issues: ReadonlyArray<FieldIssue>, field: string): FieldIssue => {
  const issue = issues.find((candidate) => candidate.field === field)
  if (issue === undefined) throw new Error(`Expected an issue for "${field}"`)
  return issue
}

describe("F builders", () => {
  it("builds every field type with defaults and options", () => {
    expect(F.number("Rate", 7, { min: 0, max: 100, step: 0.1, unit: "%", prefix: "$" })).toEqual({
      type: "number",
      label: "Rate",
      default: 7,
      min: 0,
      max: 100,
      step: 0.1,
      unit: "%",
      prefix: "$",
    })

    expect(F.text("Name", "Ada", { multiline: true, mono: true, primary: true })).toEqual({
      type: "text",
      label: "Name",
      default: "Ada",
      multiline: true,
      mono: true,
      primary: true,
    })
    expect(F.text("Name").default).toBe("")

    expect(
      F.choice("Mode", "format", [
        ["format", "Format"],
        ["minify", "Minify"],
      ]),
    ).toEqual({
      type: "choice",
      label: "Mode",
      default: "format",
      options: [
        { value: "format", label: "Format" },
        { value: "minify", label: "Minify" },
      ],
    })

    expect(F.toggle("Enabled")).toEqual({ type: "toggle", label: "Enabled", default: false })
    expect(F.color("Ink", "#123456", { alpha: true })).toEqual({
      type: "color",
      label: "Ink",
      default: "#123456",
      alpha: true,
    })
    expect(F.date("Day")).toEqual({ type: "date", label: "Day", default: "today" })

    expect(
      F.list("Rows", { label: F.text("Label") }, [{ label: "One" }], {
        itemLabel: "Row",
        min: 0,
        max: 5,
      }),
    ).toEqual({
      type: "list",
      label: "Rows",
      item: { label: { type: "text", label: "Label", default: "" } },
      default: [{ label: "One" }],
      itemLabel: "Row",
      min: 0,
      max: 5,
    })
  })
})

describe("decodeValues", () => {
  it("fills every field type with its default when raw values are empty", () => {
    const fields = {
      count: F.number("Count", 3),
      name: F.text("Name", "fallback"),
      mode: F.choice("Mode", "one", [
        ["one", "One"],
        ["two", "Two"],
      ]),
      enabled: F.toggle("Enabled", true),
      tint: F.color("Tint", "#ffffff"),
      day: F.date("Day", "2026-12-06"),
      rows: F.list("Rows", { label: F.text("Label") }, [{ label: "default" }], {
        itemLabel: "Row",
      }),
    } satisfies Fields

    const { values, issues } = decodeValues(fields, {})

    expect(issues).toEqual([])
    expect(values).toEqual({
      count: 3,
      name: "fallback",
      mode: "one",
      enabled: true,
      tint: "#ffffff",
      day: "2026-12-06",
      rows: [{ label: "default" }],
    })
  })

  it("ignores raw keys that are not fields", () => {
    const { values, issues } = decodeValues({ count: F.number("Count", 1) }, { count: "2", x: 9 })

    expect(issues).toEqual([])
    expect(values).toEqual({ count: 2 })
  })

  it("keeps every field's shape even when decoding reports issues", () => {
    const fields = {
      count: F.number("Count", 3),
      mode: F.choice("Mode", "one", [["one", "One"]]),
      tint: F.color("Tint", "#ffffff"),
      day: F.date("Day", "2026-12-06"),
    } satisfies Fields

    const { values, issues } = decodeValues(fields, {
      count: "",
      mode: "other",
      tint: "nope",
      day: "not-a-date",
    })

    expect(issues.map((issue) => issue.field)).toEqual(["count", "mode", "tint", "day"])
    expect(values).toEqual({ count: 3, mode: "one", tint: "#ffffff", day: "2026-12-06" })
  })

  describe("number", () => {
    const field = F.number("Amount", 10, { min: 0, max: 100 })

    it("decodes numbers and numeric strings", () => {
      expect(decodeValues({ amount: field }, { amount: 42 }).values.amount).toBe(42)
      expect(decodeValues({ amount: field }, { amount: "42.5" }).values.amount).toBe(42.5)
      expect(decodeValues({ amount: field }, { amount: " 7 " }).values.amount).toBe(7)
      expect(decodeValues({ amount: field }, { amount: "1e2" }).values.amount).toBe(100)
      expect(decodeValues({ amount: field }, { amount: "0.5" }).values.amount).toBe(0.5)
    })

    it("uses the default for undefined and null without an issue", () => {
      expect(decodeValues({ amount: field }, {}).issues).toEqual([])
      expect(decodeValues({ amount: field }, { amount: null }).values.amount).toBe(10)
      expect(decodeValues({ amount: field }, { amount: null }).issues).toEqual([])
    })

    it("reports empty numeric input", () => {
      const { values, issues } = decodeValues({ amount: field }, { amount: "" })
      expect(values.amount).toBe(10)
      expect(issueFor(issues, "amount").message).toBe("Enter a number.")

      const whitespace = decodeValues({ amount: field }, { amount: "   " })
      expect(whitespace.values.amount).toBe(10)
      expect(issueFor(whitespace.issues, "amount").message).toBe("Enter a number.")
    })

    it("reports NaN, infinities and unparsable text", () => {
      for (const raw of [
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        "NaN",
        "nope",
      ]) {
        const { values, issues } = decodeValues({ amount: field }, { amount: raw })
        expect(values.amount, String(raw)).toBe(10)
        expect(issueFor(issues, "amount").message, String(raw)).toBe("Enter a number.")
      }
    })

    it("reports a value below min", () => {
      const { values, issues } = decodeValues({ amount: field }, { amount: "-1" })
      expect(values.amount).toBe(-1)
      expect(issueFor(issues, "amount").message).toBe("Enter a number between 0 and 100.")
    })

    it("reports a value above max", () => {
      const { values, issues } = decodeValues({ amount: field }, { amount: 101 })
      expect(values.amount).toBe(101)
      expect(issueFor(issues, "amount").message).toBe("Enter a number of at most 100.")
    })

    it("reports only the lower bound when max is absent", () => {
      const lowerOnly = F.number("Years", 1, { min: 1 })
      const { issues } = decodeValues({ years: lowerOnly }, { years: 0 })
      expect(issueFor(issues, "years").message).toBe("Enter a number of at least 1.")
    })

    it("accepts the min and max boundaries", () => {
      expect(decodeValues({ amount: field }, { amount: 0 }).issues).toEqual([])
      expect(decodeValues({ amount: field }, { amount: 100 }).issues).toEqual([])
    })

    it("reports one issue per invalid field and leaves valid fields alone", () => {
      const { values, issues } = decodeValues(
        { amount: field, years: F.number("Years", 1, { min: 1 }) },
        { amount: 101, years: 2 },
      )

      expect(values).toEqual({ amount: 101, years: 2 })
      expect(issues).toHaveLength(1)
      expect(issues[0]?.field).toBe("amount")
    })

    it("rejects non-string, non-number raw values", () => {
      const { values, issues } = decodeValues({ amount: field }, { amount: [1] })
      expect(values.amount).toBe(10)
      expect(issueFor(issues, "amount").message).toBe("Enter a number.")
    })
  })

  describe("text", () => {
    const field = F.text("Message", "fallback")

    it("keeps empty and multiline strings as-is", () => {
      expect(decodeValues({ message: field }, { message: "" }).values.message).toBe("")
      expect(decodeValues({ message: field }, { message: "a\nb" }).values.message).toBe("a\nb")
    })

    it("coerces numbers and booleans to strings", () => {
      expect(decodeValues({ message: field }, { message: 12 }).values.message).toBe("12")
      expect(decodeValues({ message: field }, { message: false }).values.message).toBe("false")
    })

    it("falls back to the default for missing or unsupported raw values without an issue", () => {
      const cases: ReadonlyArray<readonly [label: string, raw: unknown]> = [
        ["undefined", undefined],
        ["null", null],
        ["an object", { text: "no" }],
        ["an array", ["no"]],
      ]
      for (const [label, raw] of cases) {
        const { values, issues } = decodeValues({ message: field }, { message: raw })
        expect(values.message, label).toBe("fallback")
        expect(issues, label).toEqual([])
      }
    })
  })

  describe("choice", () => {
    const field = F.choice("Mode", "format", [
      ["format", "Format"],
      ["minify", "Minify"],
    ])

    it("decodes a listed option", () => {
      const { values, issues } = decodeValues({ mode: field }, { mode: "minify" })
      expect(values.mode).toBe("minify")
      expect(issues).toEqual([])
    })

    it("reports an unknown choice and falls back to the default", () => {
      const { values, issues } = decodeValues({ mode: field }, { mode: "validate" })
      expect(values.mode).toBe("format")
      expect(issueFor(issues, "mode").message).toBe("Choose one of the listed options.")
    })

    it("reports an explicitly empty choice", () => {
      const { values, issues } = decodeValues({ mode: field }, { mode: "" })
      expect(values.mode).toBe("format")
      expect(issueFor(issues, "mode").message).toBe("Choose one of the listed options.")
    })

    it("reports a non-string choice", () => {
      const { values, issues } = decodeValues({ mode: field }, { mode: 1 })
      expect(values.mode).toBe("format")
      expect(issueFor(issues, "mode").message).toBe("Choose one of the listed options.")
    })

    it("uses the default for undefined and null without an issue", () => {
      expect(decodeValues({ mode: field }, { mode: undefined })).toEqual({
        values: { mode: "format" },
        issues: [],
      })
      expect(decodeValues({ mode: field }, { mode: null })).toEqual({
        values: { mode: "format" },
        issues: [],
      })
    })
  })

  describe("toggle", () => {
    const field = F.toggle("Enabled", false)

    it("decodes booleans and their common string forms", () => {
      expect(decodeValues({ enabled: field }, { enabled: true }).values.enabled).toBe(true)
      expect(decodeValues({ enabled: field }, { enabled: false }).values.enabled).toBe(false)
      for (const raw of ["true", "TRUE", " on ", "1"]) {
        expect(decodeValues({ enabled: field }, { enabled: raw }).values.enabled, raw).toBe(true)
      }
      for (const raw of ["false", "FALSE", " off ", "0"]) {
        expect(decodeValues({ enabled: field }, { enabled: raw }).values.enabled, raw).toBe(false)
      }
    })

    it("uses the field default for empty, unknown or missing input without an issue", () => {
      const on = F.toggle("On", true)
      for (const raw of ["", "maybe", undefined, null, 2]) {
        const { values, issues } = decodeValues({ on }, { on: raw })
        expect(values.on, String(raw)).toBe(true)
        expect(issues, String(raw)).toEqual([])
      }
      expect(decodeValues({ enabled: field }, { enabled: "" }).values.enabled).toBe(false)
    })
  })

  describe("color", () => {
    const field = F.color("Ink", "#000000")

    it("decodes named, hex and functional CSS colors", () => {
      for (const color of [
        "red",
        " ReD ",
        "transparent",
        "currentColor",
        "#abc",
        "#aBcD",
        "#112233",
        "#11223344",
        "rgb(1, 2, 3)",
        "rgba(1 2 3 / 0.5)",
        "hsl(120 50% 50%)",
        "oklch(60% 0.15 30 / 50%)",
        "color(display-p3 1 0.5 0)",
      ]) {
        const { values, issues } = decodeValues({ ink: field }, { ink: color })
        expect(issues, color).toEqual([])
        expect(values.ink, color).toBe(color.trim())
      }
    })

    it("reports a bad color and falls back to the default", () => {
      for (const color of ["not-a-color", "#12345", "rgb(1, 2)", "", "   "]) {
        const { values, issues } = decodeValues({ ink: field }, { ink: color })
        expect(values.ink, color).toBe("#000000")
        expect(issueFor(issues, "ink").message, color).toBe("Enter a valid CSS color.")
      }
    })

    it("reports a non-string color", () => {
      const { values, issues } = decodeValues({ ink: field }, { ink: 0xff0000 })
      expect(values.ink).toBe("#000000")
      expect(issueFor(issues, "ink").message).toBe("Enter a valid CSS color.")
    })

    it("uses the default for undefined and null without an issue", () => {
      expect(decodeValues({ ink: field }, {})).toEqual({ values: { ink: "#000000" }, issues: [] })
      expect(decodeValues({ ink: field }, { ink: null })).toEqual({
        values: { ink: "#000000" },
        issues: [],
      })
    })
  })

  describe("date", () => {
    const field = F.date("Day", "2026-01-01")

    it("decodes today, ISO dates and ISO date-times", () => {
      for (const value of [
        "today",
        "2026-12-06",
        "2024-02-29",
        "2026-12-06T09:05",
        "2026-12-06 09:05:30",
        "2026-12-06T09:05:30.123Z",
        "2026-12-06T09:05+05:30",
      ]) {
        const { values, issues } = decodeValues({ day: field }, { day: value })
        expect(issues, value).toEqual([])
        expect(values.day, value).toBe(value)
      }
    })

    it("trims a valid date", () => {
      expect(decodeValues({ day: field }, { day: " 2026-12-06 " }).values.day).toBe("2026-12-06")
    })

    it("reports invalid, impossible and explicitly empty dates", () => {
      for (const value of [
        "",
        "   ",
        "06/12/2026",
        "2026-1-1",
        "2026-13-01",
        "2026-02-30",
        "2023-02-29",
        "2026-12-06T24:00",
        "2026-12-06T09:60",
        "2026-12-06T09:05:60",
        "Today",
      ]) {
        const { values, issues } = decodeValues({ day: field }, { day: value })
        expect(values.day, value).toBe("2026-01-01")
        expect(issueFor(issues, "day").message, value).toBe("Enter a date as YYYY-MM-DD.")
      }
    })

    it("uses the date-and-time message when withTime is set", () => {
      const timed = F.date("At", "2026-01-01T00:00", { withTime: true })
      const { issues } = decodeValues({ at: timed }, { at: "nope" })
      expect(issueFor(issues, "at").message).toBe("Enter a date and time.")
    })

    it("reports a non-string date", () => {
      const { values, issues } = decodeValues({ day: field }, { day: 20261206 })
      expect(values.day).toBe("2026-01-01")
      expect(issueFor(issues, "day").message).toBe("Enter a date as YYYY-MM-DD.")
    })

    it("uses the default for undefined and null without an issue", () => {
      expect(decodeValues({ day: field }, {})).toEqual({
        values: { day: "2026-01-01" },
        issues: [],
      })
      expect(decodeValues({ day: field }, { day: null }).issues).toEqual([])
    })
  })

  describe("list", () => {
    const item = {
      label: F.text("Label", "untitled"),
      qty: F.number("Quantity", 1, { min: 0 }),
      mode: F.choice("Mode", "one", [
        ["one", "One"],
        ["two", "Two"],
      ]),
    } satisfies Fields
    const field = F.list("Rows", item, [], { itemLabel: "Row" })

    it("decodes rows and nested field types", () => {
      const { values, issues } = decodeValues(
        { rows: field },
        { rows: [{ label: "A", qty: "2", mode: "two" }, { qty: 3 }] },
      )

      expect(issues).toEqual([])
      expect(values.rows).toEqual([
        { label: "A", qty: 2, mode: "two" },
        { label: "untitled", qty: 3, mode: "one" },
      ])
    })

    it("accepts an explicitly empty list", () => {
      expect(decodeValues({ rows: field }, { rows: [] })).toEqual({
        values: { rows: [] },
        issues: [],
      })
    })

    it("uses the default for undefined and null without an issue", () => {
      const withDefault = F.list("Rows", item, [{ label: "default", qty: 1, mode: "one" }], {
        itemLabel: "Row",
      })
      expect(decodeValues({ rows: withDefault }, {}).values.rows).toEqual([
        { label: "default", qty: 1, mode: "one" },
      ])
      expect(decodeValues({ rows: withDefault }, { rows: null }).issues).toEqual([])
    })

    it("reports a non-array value", () => {
      const { values, issues } = decodeValues({ rows: field }, { rows: "nope" })
      expect(values.rows).toEqual([])
      expect(issueFor(issues, "rows").message).toBe("Enter a list of rows.")
    })

    it("reports invalid rows and nested issues with their paths", () => {
      const { values, issues } = decodeValues(
        { rows: field },
        {
          rows: [
            "not a row",
            { label: "A", qty: "", mode: "three" },
            { label: "B", qty: 4, mode: "two" },
          ],
        },
      )

      expect(values.rows).toEqual([
        { label: "A", qty: 1, mode: "one" },
        { label: "B", qty: 4, mode: "two" },
      ])
      expect(issues.map((issue) => issue.field)).toEqual(["rows[0]", "rows[1].qty", "rows[1].mode"])
      expect(issueFor(issues, "rows[0]").message).toBe("This row is not valid.")
      expect(issueFor(issues, "rows[1].qty").message).toBe("Enter a number.")
      expect(issueFor(issues, "rows[1].mode").message).toBe("Choose one of the listed options.")
    })

    it("reports nested list issues with indexed paths", () => {
      const nested = F.list("Groups", { members: field }, [], { itemLabel: "Group" })
      const { issues } = decodeValues(
        { groups: nested },
        { groups: [{ members: [{ qty: "bad" }] }] },
      )

      expect(issueFor(issues, "groups[0].members[0].qty").message).toBe("Enter a number.")
    })
  })
})

describe("ValuesOf inference", () => {
  const fields = {
    count: F.number("Count", 1),
    name: F.text("Name"),
    mode: F.choice("Mode", "fast", [
      ["fast", "Fast"],
      ["slow", "Slow"],
    ]),
    enabled: F.toggle("Enabled"),
    tint: F.color("Tint", "#ffffff"),
    day: F.date("Day"),
    rows: F.list(
      "Rows",
      {
        label: F.text("Label"),
        qty: F.number("Quantity", 1),
      },
      [],
      { itemLabel: "Row" },
    ),
  } satisfies Fields

  type Inferred = ValuesOf<typeof fields>

  it("infers the value type of every field type", () => {
    expectTypeOf<Inferred["count"]>().toEqualTypeOf<number>()
    expectTypeOf<Inferred["name"]>().toEqualTypeOf<string>()
    expectTypeOf<Inferred["mode"]>().toEqualTypeOf<"fast" | "slow">()
    expectTypeOf<Inferred["enabled"]>().toEqualTypeOf<boolean>()
    expectTypeOf<Inferred["tint"]>().toEqualTypeOf<string>()
    expectTypeOf<Inferred["day"]>().toEqualTypeOf<string>()
    expectTypeOf<Inferred["rows"]>().toEqualTypeOf<
      ReadonlyArray<{ readonly label: string; readonly qty: number }>
    >()
  })

  it("returns ValuesOf from decodeValues", () => {
    const decoded = decodeValues(fields, {
      count: "2",
      name: "Ada",
      mode: "slow",
      enabled: true,
      tint: "#000000",
      day: "2026-12-06",
      rows: [{ label: "A", qty: "3" }],
    })

    expectTypeOf(decoded.values).toEqualTypeOf<Inferred>()
    expect(decoded.values).toEqual({
      count: 2,
      name: "Ada",
      mode: "slow",
      enabled: true,
      tint: "#000000",
      day: "2026-12-06",
      rows: [{ label: "A", qty: 3 }],
    })
  })
})
