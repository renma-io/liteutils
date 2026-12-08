import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { pairingsFor, pairingCss, pairingPreview } from "./pairings.ts"

describe("font-pairing", () => {
  it("declares the four moods and the preset copy", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("text")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["font-pairing", "Font Pairing", "design"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("runs the preset defaults and previews three stacks", () => {
    const [result] = runPresetDefaults(definition)
    expect(result?.blocks[0]?.kind).toBe("html")
    expect(result?.primaryText).toContain("Journal, Magazine, Letterpress")
    expect(result?.primaryText).toContain("--pair-1-heading:")
    const html = result?.blocks[0]
    if (html?.kind !== "html") throw new Error("the first block is not HTML")
    expect(html.sanitized).toBe(true)
    expect(html.html).toContain("Make it clear.")
  })

  it("offers three distinct pairings for every mood", () => {
    for (const mood of ["editorial", "modern", "friendly", "technical"] as const) {
      const pairings = pairingsFor(mood)
      expect(pairings).toHaveLength(3)
      expect(new Set(pairings.map((pairing) => pairing.name)).size).toBe(3)
      expect(pairings.every((pairing) => pairing.heading.length > 0)).toBe(true)
    }
  })

  it("escapes user copy and never emits a script tag", () => {
    const html = pairingPreview(
      pairingsFor("modern"),
      "Hello <script>alert(1)</script>",
      "Body & more",
      40,
      16,
    )
    expect(html).toContain("Hello &lt;script&gt;alert(1)&lt;/script&gt;")
    expect(html).toContain("Body &amp; more")
    expect(html).not.toContain("<script>")
  })

  it("writes CSS variables and handles an empty headline", () => {
    const css = pairingCss(pairingsFor("technical"))
    expect(css).toContain(":root {")
    expect(css).toContain("--pair-3-body:")
    const empty = computeWith(definition, { headline: "", body: "" })
    expect(empty.primaryText).toContain("Font pairings · editorial")
    expect(empty.blocks[0]?.kind).toBe("html")
  })
})
