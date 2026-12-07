import { describe, expect, it } from "vitest"
import {
  borderValue,
  boxShadowValue,
  clampNumber,
  cssColor,
  cssColorValue,
  decimalNumber,
  safeClassName,
  seededRandom,
  wholeNumber,
  withAlpha,
} from "./css.ts"

describe("css helper safety", () => {
  it("reduces arbitrary class names to a valid ASCII CSS identifier", () => {
    expect(safeClassName("button")).toBe("button")
    expect(safeClassName("glass_card-2")).toBe("glass_card-2")
    expect(safeClassName("  Café Card  ")).toBe("Cafe-Card")
    expect(safeClassName("9 lives")).toBe("css-9-lives")
    expect(safeClassName("--edge--")).toBe("edge")
    expect(safeClassName("a".repeat(80))).toHaveLength(48)
  })

  it("removes quotes, braces, semicolons and newlines from a class name", () => {
    const hostile = 'x"; } body { background: url(https://evil.test/a.png) }\n<p>'
    const safe = safeClassName(hostile)
    expect(safe).toBe("x-body-background-url-https-evil-test-a-png-p")
    expect(safe).toMatch(/^[a-zA-Z][a-zA-Z0-9_-]*$/u)
    expect(safe).not.toMatch(/["'{}();<>/\\.]/u)
  })

  it("falls back to css-art instead of emitting an empty selector", () => {
    expect(safeClassName("")).toBe("css-art")
    expect(safeClassName("   ")).toBe("css-art")
    expect(safeClassName("!!!")).toBe("css-art")
    expect(safeClassName("😀")).toBe("css-art")
  })

  it("clamps and rounds numbers for repeatable px values", () => {
    expect(clampNumber(5, 0, 10)).toBe(5)
    expect(clampNumber(-5, 0, 10)).toBe(0)
    expect(clampNumber(50, 0, 10)).toBe(10)
    expect(clampNumber(Number.NaN, 3, 10)).toBe(3)
    expect(wholeNumber(3.6, 0, 10)).toBe(4)
    expect(wholeNumber(-2.4, 0, 10)).toBe(0)
    expect(wholeNumber(Number.POSITIVE_INFINITY, 0, 10, 7)).toBe(7)
    expect(wholeNumber(Number.NaN, 0, 10, 7)).toBe(7)
    expect(decimalNumber(0.8333, 0.05, 2)).toBe(0.83)
    expect(decimalNumber(-1, 0.05, 2, 0.8)).toBe(0.05)
    expect(decimalNumber(Number.NaN, 0.05, 2, 0.8)).toBe(0.8)
  })

  it("parses every supported color form through the shared parser", () => {
    expect(cssColor("#abc", "#000000")).toMatchObject({
      r: 170,
      g: 187,
      b: 204,
      a: 1,
    })
    expect(cssColor("rgb(10, 20, 30)", "#000000")).toMatchObject({
      r: 10,
      g: 20,
      b: 30,
      a: 1,
    })
    const hsl = cssColor("hsl(200 50% 50%)", "#000000")
    expect(hsl.r).toBeCloseTo(63.75)
    expect(hsl.g).toBeCloseTo(148.75)
    expect(hsl.b).toBeCloseTo(191.25)
    expect(hsl.a).toBe(1)
    expect(cssColor("rebeccapurple", "#000000")).toMatchObject({
      r: 102,
      g: 51,
      b: 153,
      a: 1,
    })
    expect(cssColor("oklch(0.781 0.127 57.9)", "#000000")).toMatchObject({
      a: 1,
    })
    expect(cssColor("rgba(255, 0, 0, 0.5)", "#000000")).toMatchObject({
      r: 255,
      a: 0.5,
    })
    expect(cssColor("not-a-color", "#123456")).toMatchObject({
      r: 0x12,
      g: 0x34,
      b: 0x56,
      a: 1,
    })
  })

  it("formats opaque colors as hex and alpha colors as rgba", () => {
    expect(cssColorValue(cssColor("#F4A261", "#000"))).toBe("#F4A261")
    expect(cssColorValue(cssColor("rgba(0, 0, 0, .25)", "#000"))).toBe("rgba(0, 0, 0, 0.25)")
    const transparent = withAlpha(cssColor("#FFFFFF", "#000"), 0)
    expect(cssColorValue(transparent)).toBe("rgba(255, 255, 255, 0)")
  })

  it("builds border and shadow declarations without NaN or -0", () => {
    expect(borderValue(0, cssColor("#111", "#000"))).toBe("0")
    expect(borderValue(3, cssColor("#111", "#000"))).toBe("3px solid #111111")
    expect(boxShadowValue(0, 6, 0, cssColor("#111", "#000"))).toBe("0 6px 0 #111111")
    expect(boxShadowValue(-0, -0, -0, cssColor("#111", "#000"))).toBe("0 0 0 #111111")
    expect(boxShadowValue(-8, 12.4, 20, cssColor("#111", "#000"))).toBe("-8px 12.4px 20px #111111")
    expect(boxShadowValue(0, 0, 0, cssColor("rgba(0,0,0,.5)", "#000"))).toBe(
      "0 0 0 rgba(0, 0, 0, 0.5)",
    )
  })

  it("keeps the seeded PRNG deterministic and in range", () => {
    const first = seededRandom(7)
    const second = seededRandom(7)
    const other = seededRandom(8)
    const values = Array.from({ length: 8 }, () => first())
    expect(values).toEqual(Array.from({ length: 8 }, () => second()))
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true)
    expect(values).not.toEqual(Array.from({ length: 8 }, () => other()))
    expect(seededRandom(Number.NaN)()).toBe(seededRandom(0)())
  })
})
