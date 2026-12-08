import { describe, expect, it } from "vitest"
import type { CodeBlock, NoticeBlock, StatsBlock } from "@liteutils/toolkit"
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

describe("html-entities", () => {
  it("covers both inventory rows with their locked directions", () => {
    expect(meta.id).toBe("html-entities")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["html-entities", "HTML Encoder", "developer"],
      ["html-decode", "HTML Decoder", "developer"],
    ])
    expect(meta.presets.map((preset) => preset.locked?.dir)).toEqual(["encode", "decode"])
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
    expect(results[0]?.primaryText).toBe(
      "&lt;a href=&quot;/desk&quot;&gt;Ada &amp; Bob’s notes&lt;/a&gt;",
    )
    expect(results[1]?.primaryText).toBe("<p>Tom & Jerry’s café</p>")
    expect(first<CodeBlock>(results[0]?.blocks ?? [], "code").language).toBe("html")
    expect(first<CodeBlock>(results[1]?.blocks ?? [], "code").language).toBe("text")
  })

  it("encodes all five markup characters and leaves the rest alone", () => {
    const result = computeWith(definition, {
      dir: "encode",
      encodeSet: "markup",
      text: `<p class="note">A & B's</p>`,
    })
    expect(result.primaryText).toBe("&lt;p class=&quot;note&quot;&gt;A &amp; B&#39;s&lt;/p&gt;")
    expect(first<StatsBlock>(result.blocks, "stats").items).toContainEqual({
      label: "Changed",
      value: "8",
    })
  })

  it("encodes non-ASCII characters numerically in the aggressive set", () => {
    const result = computeWith(definition, {
      dir: "encode",
      encodeSet: "aggressive",
      text: "café ☕",
    })
    expect(result.primaryText).toBe("caf&#xE9; &#x2615;")
    expect(first<StatsBlock>(result.blocks, "stats").items).toContainEqual({
      label: "Numeric references",
      value: "2",
    })
  })

  it("decodes named, decimal and hexadecimal references", () => {
    const result = computeWith(definition, {
      dir: "decode",
      text: "&lt;p&gt;&#65;&#x42;&nbsp;&copy;&rsquo;&lt;/p&gt;",
    })
    expect(result.primaryText).toBe("<p>AB\u00a0©’</p>")
    expect(first<StatsBlock>(result.blocks, "stats").items).toContainEqual({
      label: "References decoded",
      value: "9",
    })
  })

  it("leaves unknown and invalid references untouched", () => {
    const result = computeWith(definition, {
      dir: "decode",
      text: "&bogus; &#0; &#xD800; &#x110000;",
    })
    expect(result.primaryText).toBe("&bogus; &#0; &#xD800; &#x110000;")
    expect(first<StatsBlock>(result.blocks, "stats").items).toContainEqual({
      label: "References decoded",
      value: "0",
    })
    expect(result.blocks.some((block) => block.kind === "notice")).toBe(true)
  })

  it("returns a notice for empty input", () => {
    expect(noticeOf(computeWith(definition, { dir: "encode", text: "" })).title).toBe(
      "Add text to encode.",
    )
  })
})
