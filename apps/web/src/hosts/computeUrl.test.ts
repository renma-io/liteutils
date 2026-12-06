// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { F } from "@liteutils/toolkit"
import { readUrlState, urlStateFor } from "./computeUrl.ts"

const fields = {
  principal: F.number("Starting amount", 10_000, { min: 0 }),
  rate: F.number("Annual interest rate", 7, { min: -50, max: 100 }),
  years: F.number("Time", 20, { min: 1, max: 100 }),
  compounding: F.choice("Interest compounds", "monthly", [
    ["yearly", "Yearly"],
    ["monthly", "Monthly"],
  ]),
  deposit: F.number("Regular deposit", 200, { min: 0 }),
  depositEvery: F.choice("Deposit every", "month", [
    ["month", "Month"],
    ["year", "Year"],
  ]),
  note: F.text("Note", "private"),
  rows: F.list("Rows", { label: F.text("Label") }, [], { itemLabel: "Row" }),
}

const defaults = {
  principal: "10000",
  rate: "7",
  years: "20",
  compounding: "monthly",
  deposit: "200",
  depositEvery: "month",
  note: "private",
  rows: [],
}

const locked = new Set(["depositEvery"])

describe("compute URL state", () => {
  it("reads safe fields and ignores text, lists, unknown choices and locked fields", () => {
    const values = readUrlState(
      fields,
      locked,
      "?principal=5000&rate=8&years=30&compounding=yearly&deposit=250&depositEvery=year&note=leak&rows=%5B%5D&mystery=1",
    )

    expect(values).toEqual({
      principal: "5000",
      rate: "8",
      years: "30",
      compounding: "yearly",
      deposit: "250",
    })
  })

  it("reads toggles and ignores malformed toggle tokens", () => {
    const toggles = { enabled: F.toggle("Enabled", false) }
    expect(readUrlState(toggles, new Set(), "?enabled=true")).toEqual({ enabled: true })
    expect(readUrlState(toggles, new Set(), "?enabled=off")).toEqual({ enabled: false })
    expect(readUrlState(toggles, new Set(), "?enabled=maybe")).toEqual({})
  })

  it("writes only non-default safe values and keeps undeclared parameters", () => {
    const search = urlStateFor(
      fields,
      defaults,
      {
        ...defaults,
        rate: "8",
        years: "30",
        compounding: "yearly",
        note: "secret",
      },
      locked,
      "?utm_source=desk&rate=7&depositEvery=year",
    )

    expect(search).toBe("?utm_source=desk&rate=8&years=30&compounding=yearly")
    expect(search).not.toContain("note=")
    expect(search).not.toContain("depositEvery=")
  })

  it("removes the tool's parameters when every value returns to its default", () => {
    expect(urlStateFor(fields, defaults, defaults, locked, "?rate=8&utm_source=desk")).toBe(
      "?utm_source=desk",
    )
    expect(urlStateFor(fields, defaults, defaults, locked, "?rate=8")).toBe("")
  })

  it("reads and writes color and date fields", () => {
    const safe = {
      accent: F.color("Accent", "#112233"),
      start: F.date("Start", "2026-01-01"),
    }
    const base = { accent: "#112233", start: "2026-01-01" }

    expect(readUrlState(safe, new Set(), "?accent=%23123456&start=2026-02-03")).toEqual({
      accent: "#123456",
      start: "2026-02-03",
    })
    expect(urlStateFor(safe, base, { accent: "#123456", start: "2026-02-03" }, new Set())).toBe(
      "?accent=%23123456&start=2026-02-03",
    )
  })

  it("round-trips the safe subset", () => {
    const raw = {
      ...defaults,
      principal: "0",
      rate: "9.5",
      years: "1",
      compounding: "yearly",
      deposit: "0",
    }
    const search = urlStateFor(fields, defaults, raw, locked)
    const values = readUrlState(fields, locked, search)
    expect(values).toEqual({
      principal: "0",
      rate: "9.5",
      years: "1",
      compounding: "yearly",
      deposit: "0",
    })
  })
})
