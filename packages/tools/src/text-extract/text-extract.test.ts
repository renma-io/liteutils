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

describe("text-extract", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(6)
    for (const result of results) {
      expect(result.primaryText?.length ?? 0).toBeGreaterThan(0)
      expect(codeOf(result.blocks).kind).toBe("code")
    }
  })

  it("ships six locked presets with complete copy", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown", "csv"])
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.locked]),
    ).toEqual([
      ["extract-emails", "Extract Emails", "text", { mode: "emails" }],
      ["extract-hashtags", "Extract Hashtags", "text", { mode: "hashtags" }],
      ["extract-mentions", "Extract Mentions", "text", { mode: "mentions" }],
      ["extract-numbers", "Extract Numbers", "text", { mode: "numbers" }],
      ["extract-phone-numbers", "Extract Phone Numbers", "text", { mode: "phones" }],
      ["extract-urls", "Extract URLs", "text", { mode: "urls" }],
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
  })

  it("extracts email addresses without display names", () => {
    const result = computeWith(definition, {
      text: "Ada <ada@example.com>, Grace <grace@navy.mil>, ada@example.com",
    })
    expect(result.primaryText).toBe("ada@example.com\ngrace@navy.mil")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Matches", value: "3" })
  })

  it("extracts hashtags and mentions with or without the marker", () => {
    const hashtags = computeWith(definition, {
      text: "#math #computing #math, C# and issue#4",
      mode: "hashtags",
    })
    expect(hashtags.primaryText).toBe("#math\n#computing")
    const bare = computeWith(definition, {
      text: "#math #computing",
      mode: "hashtags",
      includeMarker: false,
    })
    expect(bare.primaryText).toBe("math\ncomputing")
    const mentions = computeWith(definition, {
      text: "Thanks @ada and @grace; ada@example.com",
      mode: "mentions",
      includeMarker: false,
    })
    expect(mentions.primaryText).toBe("ada\ngrace")
  })

  it("extracts integers, decimals and grouped numbers", () => {
    const result = computeWith(definition, {
      text: "1,200 apples, 3.5 kg, -7°, 1, 2",
      mode: "numbers",
    })
    expect(result.primaryText).toBe("1,200\n3.5\n-7\n1\n2")
  })

  it("extracts phone numbers and keeps their punctuation", () => {
    const result = computeWith(definition, {
      text: "Call +1 (555) 010-2030 or 555.019.2040. Not 1234.",
      mode: "phones",
    })
    expect(result.primaryText).toBe("+1 (555) 010-2030\n555.019.2040")
  })

  it("extracts http, https and www links and strips trailing punctuation", () => {
    const result = computeWith(definition, {
      text: "See https://example.com/a?b=1, www.example.org. and (https://example.com/x)",
      mode: "urls",
    })
    expect(result.primaryText).toBe(
      "https://example.com/a?b=1\nwww.example.org\nhttps://example.com/x",
    )
  })

  it("dedupes and sorts with a natural collator", () => {
    const result = computeWith(definition, {
      text: "item10@example.com item2@example.com item10@example.com",
      unique: true,
      sort: true,
    })
    expect(result.primaryText).toBe("item2@example.com\nitem10@example.com")
  })

  it("returns a notice for empty text and a useful empty result when nothing matches", () => {
    const empty = computeWith(definition, { text: "   " })
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "info" })
    const none = computeWith(definition, { text: "no addresses here" })
    expect(codeOf(none.blocks).code).toBe("")
    expect(noticeOf(none.blocks)).toMatchObject({ tone: "info", title: "No email addresses found" })
  })

  it("caps a huge result instead of building an unbounded page", () => {
    const text = Array.from({ length: 5100 }, (_, index) => `n${index}@example.com`).join(" ")
    const result = computeWith(definition, { text })
    expect(codeOf(result.blocks).code.split("\n")).toHaveLength(5000)
    expect(noticeOf(result.blocks)).toMatchObject({ tone: "warn", title: "The list was capped" })
  })
})
