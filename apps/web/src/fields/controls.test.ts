// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { Effect } from "effect"
import { HtmlServer } from "effect/ui/html"
import { DevFieldsPage } from "../pages/DevFieldsPage.ts"
import {
  addListRow,
  alphaOf,
  dateParts,
  hexOf,
  isCalendarDate,
  listRows,
  moveListRow,
  rawValue,
  rawValues,
  removeListRow,
  rowIds,
  updateListRow,
  withAlpha,
  withRowIds,
} from "./model.ts"
import { F } from "@liteutils/toolkit"

const render = Effect.map(HtmlServer.renderToHtml(DevFieldsPage, {}), (rendered) => rendered.html)

const TYPES = ["number", "text", "choice", "toggle", "color", "date", "list"] as const

describe("field controls", () => {
  it("renders every FieldSpec type in the gallery", async () => {
    const html = await Effect.runPromise(render)

    expect(html).toContain("data-field-gallery")
    expect(html).toContain("Field gallery")
    for (const type of TYPES) {
      expect(html).toContain(`data-field-type="${type}"`)
    }
    expect(html).toContain('data-field-type="number"')
    expect(html).toContain('data-field-path="quantity"')
    expect(html).toContain('data-field-path="rows"')
  })

  it("renders an inline issue for every field type", async () => {
    const html = await Effect.runPromise(render)
    const issueSection = html.slice(html.indexOf("Issue states"))
    expect(issueSection.length).toBeGreaterThan(0)

    for (const type of TYPES) {
      expect(issueSection).toContain(`data-field-type="${type}"`)
    }
    expect(issueSection.match(/aria-invalid="true"/g)?.length ?? 0).toBeGreaterThanOrEqual(
      TYPES.length,
    )
    expect(issueSection.match(/role="alert"/g)?.length ?? 0).toBeGreaterThanOrEqual(TYPES.length)
    expect(issueSection).toContain("Enter a number of at most 10.")
    expect(issueSection).toContain("Shorten this title to 12 characters or fewer.")
    expect(issueSection).toContain("This switch is locked by the selected preset.")
    expect(issueSection).toContain("Enter a valid CSS color.")
    expect(issueSection).toContain("Enter a date as YYYY-MM-DD.")
    expect(issueSection).toContain("Choose one of the listed options.")
  })

  it("keeps help text smaller than the label and names every control", async () => {
    const html = await Effect.runPromise(render)

    expect(html).toContain("field-label")
    expect(html).toContain("field-hint")
    expect(html).toContain('name="quantity"')
    expect(html).toMatch(/for="fld-[^"]+"/)
    expect(html).not.toContain('for="_1b_')
    expect(html).toContain('name="quality"')
    expect(html).toContain('aria-label="Ink color picker"')
    expect(html).toContain('aria-label="Trim leading spaces"')
    expect(html).toContain('aria-label="Reorder Line 1"')
    expect(html).toContain('aria-label="Remove Line 1"')
    expect(html).toContain('aria-label="Add line"')
  })
})

describe("raw field mapping", () => {
  it("normalises defaults for every type", () => {
    const fields = {
      amount: F.number("Amount", 7),
      title: F.text("Title", "hello"),
      mode: F.choice("Mode", "a", [
        ["a", "A"],
        ["b", "B"],
      ]),
      flag: F.toggle("Flag", true),
      ink: F.color("Ink", "#123456"),
      day: F.date("Day", "today"),
    }
    expect(rawValues(fields)).toEqual({
      amount: "7",
      title: "hello",
      mode: "a",
      flag: true,
      ink: "#123456",
      day: "today",
    })
  })

  it("preserves half-typed numbers and invalid choices until decode", () => {
    expect(rawValue(F.number("Amount", 7), "1.")).toBe("1.")
    expect(rawValue(F.number("Amount", 7), 1.5)).toBe("1.5")
    expect(rawValue(F.choice("Mode", "a", [["a", "A"]]), "mystery")).toBe("mystery")
    expect(rawValue(F.toggle("Flag", true), false)).toBe(false)
  })

  it("keeps rows in the raw model and gives every row a stable id", () => {
    const spec = F.list("Lines", { name: F.text("Name") }, [{ name: "one" }, { name: "two" }], {
      itemLabel: "Line",
    })
    const rows = listRows(spec, undefined)
    expect(rows).toEqual([{ name: "one" }, { name: "two" }])
    expect(rowIds("lines", rows)).toEqual(["lines:row-0", "lines:row-1"])
    expect(withRowIds("lines", rows)[0]).toMatchObject({
      name: "one",
      __liteutilsRowId: "lines:row-0",
    })
  })

  it("moves, adds and removes rows without mutating the input", () => {
    const spec = F.list("Lines", { name: F.text("Name") }, [], {
      itemLabel: "Line",
      min: 1,
      max: 3,
    })
    const rows = withRowIds("lines", [{ name: "one" }, { name: "two" }])
    const moved = moveListRow("lines", rows, 0, 1)
    expect(moved.map((row) => row["name"])).toEqual(["two", "one"])
    expect(rows.map((row) => row["name"])).toEqual(["one", "two"])

    const added = addListRow("lines", spec, moved)
    expect(added).toHaveLength(3)
    expect(added[2]?.["name"]).toBe("")

    const removed = removeListRow("lines", added, 1)
    expect(removed.map((row) => row["name"])).toEqual(["two", ""])

    const edited = updateListRow("lines", removed, 0, "name", "changed")
    expect(edited[0]?.["name"]).toBe("changed")
    expect(removed[0]?.["name"]).toBe("two")
  })
})

describe("date and color mapping", () => {
  it("splits ISO dates, datetimes and today", () => {
    const now = new Date(2026, 11, 6, 15, 30)
    expect(dateParts("2026-12-06", now)).toEqual({ date: "2026-12-06", time: "00:00" })
    expect(dateParts("2026-12-06T09:15", now)).toEqual({
      date: "2026-12-06",
      time: "09:15",
    })
    expect(dateParts("2026-12-06 09:15:30Z", now)).toEqual({
      date: "2026-12-06",
      time: "09:15",
    })
    expect(dateParts("today", now)).toEqual({ date: "2026-12-06", time: "00:00" })
    expect(dateParts("not a date", now)).toEqual({ date: "2026-12-06", time: "00:00" })
  })

  it("rejects dates that do not exist", () => {
    expect(isCalendarDate("2024-02-29")).toBe(true)
    expect(isCalendarDate("2026-02-29")).toBe(false)
    expect(isCalendarDate("2026-02-31")).toBe(false)
    expect(isCalendarDate("2026-13-01")).toBe(false)
  })

  it("normalises hex and rgb alpha", () => {
    expect(hexOf("#abc")).toBe("#aabbcc")
    expect(hexOf("#12345678")).toBe("#123456")
    expect(alphaOf("#12345680")).toBeCloseTo(128 / 255)
    expect(alphaOf("rgba(10, 20, 30, 0.5)")).toBe(0.5)
    expect(withAlpha("#123456", 0.5)).toBe("#12345680")
    expect(withAlpha("rgb(255, 0, 0)", 1)).toBe("#ff0000ff")
  })
})
