import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { formatYaml, parseYaml, YamlError } from "./yaml.ts"

const DOCUMENT = [
  "# a small config",
  "name: Liteutils",
  "version: 2",
  "private: true",
  "tags:",
  "  - local",
  '  - "two words"',
  "settings:",
  "  theme: paper",
  "  density: 2",
  "  nested:",
  "    a: [1, 2, 3]",
  '    b: {x: 1, y: "two"}',
  "description: |",
  "  line one",
  "  line two",
  "folded: >-",
  "  one",
  "  two",
].join("\n")

describe("yaml-formatter", () => {
  it("declares both inventory presets and their copy", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("text")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["yaml-formatter", "YAML Formatter", "developer"],
      ["yaml-json", "YAML ⇄ JSON", "data"],
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
    expect(meta.presets[0]?.locked).toEqual({ mode: "format" })
    expect(meta.presets[1]?.defaults).toEqual({ mode: "to-json" })
    expect(meta.presets[1]).not.toHaveProperty("locked")
  })

  it("runs both presets' defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    expect(results[0]?.primaryText).toContain("name: Liteutils")
    expect(results[1]?.primaryText).toContain('"name": "Liteutils"')
  })

  it("parses mappings, sequences, flow values, comments and block scalars", () => {
    const value = parseYaml(DOCUMENT)
    expect(value).toEqual({
      name: "Liteutils",
      version: 2,
      private: true,
      tags: ["local", "two words"],
      settings: {
        theme: "paper",
        density: 2,
        nested: { a: [1, 2, 3], b: { x: 1, y: "two" } },
      },
      description: "line one\nline two\n",
      folded: "one two",
    })
  })

  it("formats canonically and round-trips its own output", () => {
    const value = parseYaml(DOCUMENT)
    const yaml = formatYaml(value)
    expect(yaml).toContain('description: "line one\\nline two\\n"')
    expect(parseYaml(yaml)).toEqual(value)
    expect(formatYaml(parseYaml(yaml))).toBe(yaml)
  })

  it("sorts keys only when asked", () => {
    expect(formatYaml({ b: 1, a: 2 })).toBe("b: 1\na: 2\n")
    expect(formatYaml({ b: 1, a: 2 }, 2, true)).toBe("a: 2\nb: 1\n")
    const result = computeWith(definition, { sortKeys: true, mode: "to-json" })
    expect(result.primaryText?.indexOf('"name"') ?? -1).toBeLessThan(
      result.primaryText?.indexOf('"settings"') ?? -1,
    )
  })

  it("converts JSON to YAML and rejects malformed JSON", () => {
    const converted = computeWith(definition, {
      mode: "from-json",
      text: '{"b":2,"a":[true,null,"two words"]}',
      indent: "4",
    })
    expect(converted.primaryText).toContain("a:\n    - true\n    - null\n    - two words")
    expect(converted.primaryText).toContain("b: 2")
    const broken = computeWith(definition, { mode: "from-json", text: "{oops" })
    expect(broken.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("returns a line-numbered error for duplicates, anchors and bad indentation", () => {
    expect(() => parseYaml("a: 1\na: 2")).toThrowError(YamlError)
    try {
      parseYaml("a: 1\na: 2")
    } catch (cause) {
      expect(cause).toMatchObject({ line: 2, message: 'Duplicate key "a".' })
    }
    expect(() => parseYaml("a: &anchor 1")).toThrow(/Anchors/u)
    expect(() => parseYaml("a:\n  b: 1\n c: 2")).toThrow(/indentation/iu)
    expect(() => parseYaml("a: 1\n---\nb: 2")).toThrow(/Multiple/u)
  })

  it("returns a notice for an empty document instead of throwing", () => {
    const empty = computeWith(definition, { text: "   \n# only a comment\n" })
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "info" })
    expect(empty.primaryText).toContain("Paste a YAML or JSON document")
  })
})
