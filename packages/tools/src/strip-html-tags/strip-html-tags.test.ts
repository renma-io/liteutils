import { describe, expect, it } from "vitest"
import type { CodeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks[0]
  if (block?.kind !== "code") throw new Error("the first block is not a code block")
  return block as CodeBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

describe("strip-html-tags", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    expect(results[0]?.primaryText).toBe(
      "Field Notes\n\nA small page with & an entity.\n\nOne\nTwo",
    )
    expect(codeOf(results[0]?.blocks ?? []).code).toBe(
      "Field Notes\n\nA small page with & an entity.\n\nOne\nTwo",
    )
  })

  it("ships the inventory preset with complete copy", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("text")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["strip-html-tags", "Strip HTML Tags", "text"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)
  })

  it("removes scripts and styles before stripping the tags", () => {
    const result = computeWith(definition, {
      text: "<style>p{color:red}</style><p>Hello</p><script>alert('no')</script><p>World</p>",
    })
    expect(result.primaryText).toBe("Hello\n\nWorld")
    expect(result.primaryText).not.toContain("alert")
    expect(result.primaryText).not.toContain("color:red")
  })

  it("keeps script contents when asked", () => {
    const result = computeWith(definition, {
      text: "<script>alert('kept')</script><p>Text</p>",
      dropScripts: false,
    })
    expect(result.primaryText).toContain("alert('kept')")
    expect(result.primaryText).toContain("Text")
  })

  it("decodes named and numeric entities", () => {
    const result = computeWith(definition, {
      text: "<p>&amp; &lt; &gt; &quot; &#39; &#x41; &copy; &unknown;</p>",
    })
    expect(result.primaryText).toBe("& < > \" ' A \u00A9 &unknown;")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Entities decoded", value: "7" })
  })

  it("leaves entities alone when decoding is off", () => {
    const result = computeWith(definition, {
      text: "<p>A &amp; B</p>",
      decodeEntities: false,
    })
    expect(result.primaryText).toBe("A &amp; B")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Entities decoded", value: "0" })
  })

  it("flattens line breaks when asked and collapses spaces", () => {
    const result = computeWith(definition, {
      text: "<h1>One</h1>\n<p>Two   three</p><br>four",
      keepBreaks: false,
    })
    expect(result.primaryText).toBe("One Two three four")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Lines", value: "1" })
  })

  it("handles empty and tag-only input", () => {
    const empty = computeWith(definition, { text: "" })
    expect(empty.primaryText).toBe("")
    expect(codeOf(empty.blocks).code).toBe("")
    expect(statsOf(empty.blocks).items).toContainEqual({ label: "Tags removed", value: "0" })
    const tags = computeWith(definition, { text: "<div><span></span></div>" })
    expect(tags.primaryText).toBe("")
    expect(statsOf(tags.blocks).items).toContainEqual({ label: "Tags removed", value: "4" })
  })

  it("removes malformed and unclosed tags without inventing text", () => {
    const result = computeWith(definition, { text: "a < b and <b>bold" })
    expect(result.primaryText).toBe("a < b and bold")
  })
})
