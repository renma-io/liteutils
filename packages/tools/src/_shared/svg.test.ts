import { describe, expect, it } from "vitest"
import { minifySvg, svgDimensions } from "./svg.ts"

describe("svg helpers", () => {
  it("reads intrinsic dimensions from attributes and viewBox", () => {
    expect(svgDimensions('<svg width="120" height="90"></svg>')).toEqual({
      width: 120,
      height: 90,
    })
    expect(svgDimensions('<svg viewBox="0 0 24 12"></svg>')).toEqual({ width: 24, height: 12 })
    expect(svgDimensions('<svg width="1in" height="2in"></svg>')).toEqual({
      width: 96,
      height: 192,
    })
    expect(svgDimensions("<svg></svg>")).toEqual({ width: 300, height: 150 })
  })

  it("keeps the aspect ratio when only one dimension is present", () => {
    expect(svgDimensions('<svg width="200" viewBox="0 0 100 50"></svg>')).toEqual({
      width: 200,
      height: 50,
    })
    expect(svgDimensions('<svg height="200" viewBox="0 0 50 100"></svg>')).toEqual({
      width: 50,
      height: 200,
    })
  })

  it("minifies tags while preserving text, quotes and animation elements", () => {
    const source = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">
  <!-- exported from a drawing app -->
  <metadata>made on a laptop</metadata>
  <title>Sun stamp</title>
  <circle cx="60" cy="60" r="46" fill="#F4A261">
    <animate attributeName="r" values="46;52;46" dur="3s" repeatCount="indefinite" />
  </circle>
</svg>`
    expect(minifySvg(source, true)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><title>Sun stamp</title><circle cx="60" cy="60" r="46" fill="#F4A261"><animate attributeName="r" values="46;52;46" dur="3s" repeatCount="indefinite"/></circle></svg>',
    )
  })

  it("keeps editor metadata when stripping is off", () => {
    const source = '<svg xmlns="http://www.w3.org/2000/svg"><metadata>x</metadata></svg>'
    expect(minifySvg(source, false)).toContain("<metadata>x</metadata>")
    expect(minifySvg(source, true)).not.toContain("<metadata>")
  })
})
