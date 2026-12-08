import { describe, expect, it } from "vitest"
import type { CodeBlock, NoticeBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const first = <T extends { readonly kind: string }>(
  blocks: ReadonlyArray<{ readonly kind: string }>,
  kind: T["kind"],
): T => {
  const block = blocks.find((candidate) => candidate.kind === kind)
  if (block === undefined) throw new Error(`the result has no ${kind} block`)
  return block as T
}

const noticeOf = (result: ReturnType<typeof computeWith>): NoticeBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block
}

describe("clamp-generator", () => {
  it("covers both inventory rows with exact names and categories", () => {
    expect(meta.id).toBe("clamp-generator")
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("css")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["clamp-generator", "CSS clamp() Generator", "developer"],
      ["responsive-font-calculator", "Responsive Font Calculator", "design"],
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })

  it("answers every preset from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    expect(results[0]?.primaryText).toBe("font-size: clamp(1rem, calc(0.714rem + 1.429vw), 2rem);")
    expect(results[1]?.primaryText).toBe(
      "font-size: clamp(1rem, calc(0.857rem + 0.714vw), 1.5rem);",
    )
    for (const result of results) {
      expect(first<CodeBlock>(result.blocks, "code").language).toBe("css")
    }
  })

  it("matches the linear function at the ends and in the middle", () => {
    const result = computeWith(definition, {})
    const table = first<TableBlock>(result.blocks, "table")
    expect(table.rows[0]).toEqual(["320 px", "1rem", "1rem"])
    expect(table.rows[1]).toEqual(["390 px", "1.063rem", "1.063rem"])
    expect(table.rows[3]).toEqual(["768 px", "1.4rem", "1.4rem"])
    expect(table.rows[6]).toEqual(["1440 px", "2rem", "2rem"])
    expect(table.rows[7]).toEqual(["1920 px", "2rem", "2.429rem"])
    const stats = first<StatsBlock>(result.blocks, "stats")
    expect(stats.items).toContainEqual({ label: "At 768 px", value: "1.4rem" })
  })

  it("writes the preferred value in pixels when asked", () => {
    const result = computeWith(definition, {
      outputUnit: "px",
      minSize: 14,
      maxSize: 20,
      minViewport: 400,
      maxViewport: 1200,
    })
    expect(result.primaryText).toBe("font-size: clamp(14px, calc(11px + 0.75vw), 20px);")
  })

  it("returns notices for a backwards range and a minimum above the maximum", () => {
    expect(noticeOf(computeWith(definition, { minViewport: 1440, maxViewport: 320 })).title).toBe(
      "The viewport range runs backwards.",
    )
    expect(noticeOf(computeWith(definition, { minSize: 40, maxSize: 20 })).title).toBe(
      "The minimum size is larger than the maximum.",
    )
  })
})
