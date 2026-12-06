import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

describe("css-pattern-generator", () => {
  it("builds the frozen default dots pattern from preset defaults", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText).toContain("Dots · 12px · #111111 on #F4F0E8")
    expect(result.primaryText).toContain(
      "background-image: radial-gradient(#111111 1.5px, transparent 1.5px);",
    )
    expect(result.primaryText).toContain("background-size: 12px 12px;")
  })

  it("renders every pattern with the legacy gradient formulas", () => {
    expect(computeWith(definition, { pattern: "grid" }).primaryText).toContain(
      "Grid · 12px",
    )
    expect(computeWith(definition, { pattern: "stripes" }).primaryText).toContain(
      "repeating-linear-gradient(45deg, #111111 0 3px, #F4F0E8 3px 12px)",
    )
    expect(computeWith(definition, { pattern: "checkerboard" }).primaryText).toContain(
      "conic-gradient(#111111 25%, #F4F0E8 0 50%, #111111 0 75%, #F4F0E8 0)",
    )
    expect(computeWith(definition, { pattern: "crosshatch" }).primaryText).toContain(
      "repeating-linear-gradient(-45deg, #111111 0 1px, transparent 1px 12px)",
    )
  })

  it("honours custom colours", () => {
    expect(
      computeWith(definition, { background: "rgb(0, 0, 0)", foreground: "white" }).primaryText,
    ).toContain("#FFFFFF on #000000")
  })

  it("maps legacy options and falls back on bad values", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("css-pattern-generator has no legacyOptions")
    expect(legacy({}, "css-pattern-generator")).toEqual({
      pattern: "dots",
      size: 12,
      foreground: "#111111",
      background: "#F4F0E8",
    })
    expect(
      legacy(
        { pattern: "stripes", size: "32", foreground: "#2A9D8F", background: "#FFFFFF" },
        "css-pattern-generator",
      ),
    ).toEqual({
      pattern: "stripes",
      size: 32,
      foreground: "#2A9D8F",
      background: "#FFFFFF",
    })
    expect(
      legacy(
        { pattern: "unknown", size: "900", foreground: "nope", background: "also nope" },
        "css-pattern-generator",
      ),
    ).toMatchObject({
      pattern: "dots",
      size: 200,
      foreground: "#111111",
      background: "#F4F0E8",
    })
  })
})
