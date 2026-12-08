import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { expandTabs, keywordsFor, tokenizeLine } from "./render.ts"
import { context } from "../_shared/fileFixtures.ts"

type Values = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<Values> = {}): Values => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const texts = (line: string, language: string): ReadonlyArray<string> =>
  tokenizeLine(line, language).map((token) => token.text)

describe("code-to-image", () => {
  it("declares a main-thread job that produces one image", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.primaryAction).toBe("Render")
    expect(meta.accepts).toMatchObject({ tokens: ["text"], multiple: false, min: 0 })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("code-to-image")
  })

  it("tokenizes keywords, strings, numbers and comments", () => {
    const tokens = tokenizeLine('const answer = "yes" // note', "typescript")
    expect(tokens).toEqual([
      { kind: "keyword", text: "const" },
      { kind: "plain", text: " answer = " },
      { kind: "string", text: '"yes"' },
      { kind: "plain", text: " " },
      { kind: "comment", text: "// note" },
    ])
    expect(tokenizeLine("SELECT 42 -- answer", "sql").map((token) => token.kind)).toEqual([
      "keyword",
      "plain",
      "number",
      "plain",
      "comment",
    ])
    expect(tokenizeLine("value = 0x2a", "python").find((token) => token.kind === "number")).toEqual(
      { kind: "number", text: "0x2a" },
    )
    expect(keywordsFor("python").has("def")).toBe(true)
    expect(keywordsFor("unknown").size).toBe(0)
  })

  it("expands tabs to two spaces and keeps text stable", () => {
    expect(expandTabs("\tif\tx")).toBe("  if  x")
    expect(expandTabs("\tx", 4)).toBe("    x")
    expect(texts("plain text", "plain")).toEqual(["plain text"])
  })

  it("returns a notice for empty code instead of throwing", async () => {
    const result = await definition.run(
      { files: [], values: values({ code: "  \n\t " }), presetSlug: "code-to-image" },
      context(),
    )
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Nothing to render.",
    })
  })

  it("ships complete copy and the design and social categories", () => {
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      name: "Code to Image",
      category: "developer",
      alsoIn: ["design", "social"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
