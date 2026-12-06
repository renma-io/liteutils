import { describe, expect, it } from "vitest"
import type { CodeBlock, NoticeBlock, StatsBlock } from "@liteutils/toolkit"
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

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "notice")
  if (block?.kind !== "notice") throw new Error("the result has no notice block")
  return block as NoticeBlock
}

describe("find-replace", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText).toBe("The dog sat on the mat while the dog watched.")
    expect(codeOf(result.blocks).code).toBe("The dog sat on the mat while the dog watched.")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Replacements", value: "2" },
      { label: "Lines", value: "1" },
    ])
  })

  it("replaces only the first literal match when asked", () => {
    const result = computeWith(definition, {
      text: "cat cat cat",
      find: "cat",
      replace: "dog",
      all: false,
    })
    expect(result.primaryText).toBe("dog cat cat")
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Replacements", value: "1" })
  })

  it("supports regular expressions, flags and capture groups", () => {
    const result = computeWith(definition, {
      text: "Ada <ada@example.com>, Grace <grace@example.com>",
      find: "([\\w.]+)@example\\.com",
      replace: "$1@new.test",
      mode: "regex",
      flags: "gi",
      all: true,
    })
    expect(result.primaryText).toBe("Ada <ada@new.test>, Grace <grace@new.test>")
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Replacements", value: "2" })
  })

  it("reports an unreadable regular expression without throwing", () => {
    const result = computeWith(definition, {
      text: "the cat",
      find: "(",
      mode: "regex",
      flags: "gi",
    })
    expect(noticeOf(result.blocks)).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That regular expression could not be read.",
    })
    expect(result.primaryText).toBe("the cat")
  })

  it("treats an empty search as a no-op", () => {
    const result = computeWith(definition, { text: "the cat", find: "", replace: "dog" })
    expect(result.primaryText).toBe("the cat")
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Replacements", value: "0" })
  })

  it("keeps replacement dollars literal in plain mode", () => {
    const result = computeWith(definition, {
      text: "cat",
      find: "cat",
      replace: "$1",
      mode: "plain",
    })
    expect(result.primaryText).toBe("$1")
  })

  it("maps every legacy option and its old fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("find-replace has no legacyOptions")
    expect(legacyOptions({}, "find-replace")).toEqual({
      find: "",
      replace: "",
      mode: "plain",
      flags: "gi",
      all: true,
    })
    expect(
      legacyOptions(
        {
          search: "a",
          replace: "b",
          mode: "regex",
          flags: "gm",
          all: "false",
        },
        "find-replace",
      ),
    ).toEqual({ find: "a", replace: "b", mode: "regex", flags: "gm", all: false })
    expect(legacyOptions({ search: "a", all: "on" }, "find-replace")).toMatchObject({ all: true })
    expect(legacyOptions({ search: "a", all: "0" }, "find-replace")).toMatchObject({ all: false })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "find-replace",
      name: "Find & Replace",
      category: "text",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.find).toMatchObject({ type: "text", default: "cat" })
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "plain" })
    expect(meta.fields.all).toMatchObject({ type: "toggle", default: true })
  })
})
