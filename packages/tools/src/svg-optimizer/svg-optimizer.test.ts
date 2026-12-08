import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const noticeTitle = (result: ReturnType<typeof computeWith>): string => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block.title
}

describe("svg-optimizer", () => {
  it("covers the three shared inventory rows with locked modes", () => {
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "svg-optimizer",
      "svg-inspector",
      "svg-tools",
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual([
      "optimize",
      "inspect",
      "view",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "SVG Optimizer",
      "SVG Inspector",
      "SVG Viewer",
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("answers every preset from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(3)
    expect(results[0]?.primaryText).toContain("<animate")
    expect(results[1]?.blocks[0]?.kind).toBe("stats")
    expect(results[2]?.blocks[0]?.kind).toBe("svg")
    expect(results[1]?.primaryText).toContain("<svg")
  })

  it("inspects size, viewBox and element counts", () => {
    const result = computeWith(definition, {
      mode: "inspect",
      text: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50"><title>Badge</title><g><path d="M0 0h10"/><path d="M0 1h10"/></g><text x="1" y="2">Hi</text></svg>',
    })
    const stats = result.blocks[0]
    if (stats?.kind !== "stats") throw new Error("the inspector did not start with stats")
    expect(stats.items).toContainEqual({ label: "Size", value: "100 × 50" })
    expect(stats.items).toContainEqual({ label: "viewBox", value: "0 0 100 50" })
    expect(stats.items).toContainEqual({ label: "Elements", value: "5" })
    expect(stats.items).toContainEqual({ label: "Paths", value: "2" })
    const table = result.blocks.find((block) => block.kind === "table")
    if (table?.kind !== "table") throw new Error("the inspector has no table")
    expect(table.rows).toContainEqual(["path", "2"])
    expect(result.primaryText).toContain("<svg")
  })

  it("warns about active content and still renders the viewer preview", () => {
    const result = computeWith(definition, {
      mode: "view",
      text: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10" onclick="x()"/></svg>',
    })
    expect(result.blocks[0]?.kind).toBe("svg")
    const notice = result.blocks.find((block) => block.kind === "notice")
    if (notice?.kind !== "notice") throw new Error("the viewer has no notice")
    expect(notice.title).toBe("Active content found")
    expect(notice.body).toContain("script")
    expect(notice.body).toContain("event attribute")
  })

  it("minifies the preset sample and keeps the animation", () => {
    const result = computeWith(definition, {})
    expect(result.primaryText).toContain('<animate attributeName="r"')
    expect(result.primaryText).not.toContain("<!--")
    expect(result.primaryText).not.toContain("<metadata>")
    expect(result.primaryText).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><title>Sun stamp</title><circle cx="60" cy="60" r="46" fill="#F4A261"><animate attributeName="r" values="46;52;46" dur="3s" repeatCount="indefinite"/></circle></svg>',
    )
  })

  it("keeps metadata and comments when stripping is off", () => {
    const result = computeWith(definition, { stripMetadata: false })
    expect(result.primaryText).toContain("<metadata>made on a laptop</metadata>")
  })

  it("returns a notice for missing or malformed SVG", () => {
    expect(noticeTitle(computeWith(definition, { text: "hello" }))).toBe(
      "That does not look like SVG.",
    )
  })

  it("maps both legacy metadata ids and falls back to true", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("svg-optimizer has no legacyOptions")
    expect(legacy({}, "svg-optimizer")).toEqual({ mode: "optimize", stripMetadata: true })
    expect(legacy({ stripMetadata: "false" }, "svg-optimizer")).toEqual({
      mode: "optimize",
      stripMetadata: false,
    })
    expect(legacy({ removeMetadata: "on" }, "svg-optimizer")).toEqual({
      mode: "optimize",
      stripMetadata: true,
    })
    expect(legacy({ mode: "view" }, "svg-tools")).toMatchObject({ mode: "view" })
  })
})
