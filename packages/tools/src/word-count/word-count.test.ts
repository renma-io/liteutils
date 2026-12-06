import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

describe("word-count", () => {
  it("keeps the frozen six-line receipt at the default speed", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText).toBe(
      [
        "Words: 16",
        "Characters (with spaces): 89",
        "Characters (without spaces): 73",
        "Sentences: 3",
        "Paragraphs: 2",
        "Reading time: 5 sec at 200 wpm",
      ].join("\n"),
    )
  })

  it("counts contractions, hyphenated words and graphemes", () => {
    const result = computeWith(definition, {
      text: "Don't stop—keep going, it's well-known. 👩‍💻 Second one.",
      wpm: 100,
    })
    expect(result.primaryText).toContain("Words: 8")
    expect(result.primaryText).toContain("Sentences: 2")
    expect(result.primaryText).toContain("at 100 wpm")
  })

  it("handles empty text without dividing by zero", () => {
    const result = computeWith(definition, { text: "" })
    expect(result.primaryText).toBe(
      [
        "Words: 0",
        "Characters (with spaces): 0",
        "Characters (without spaces): 0",
        "Sentences: 0",
        "Paragraphs: 0",
        "Reading time: 0 min at 200 wpm",
      ].join("\n"),
    )
  })

  it("keeps the legacy wpm id and clamps bad values", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("word-count has no legacyOptions")
    expect(legacy({}, "word-count")).toEqual({ wpm: 200 })
    expect(legacy({ wpm: "350" }, "word-count")).toEqual({ wpm: 350 })
    expect(legacy({ wpm: "10" }, "word-count")).toEqual({ wpm: 50 })
    expect(legacy({ wpm: "2000" }, "word-count")).toEqual({ wpm: 1000 })
    expect(legacy({ wpm: "not a number" }, "word-count")).toEqual({ wpm: 200 })
  })

  it("keeps the old URL and a text output contract", () => {
    expect(meta.presets[0]?.slug).toBe("word-count")
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
  })
})
