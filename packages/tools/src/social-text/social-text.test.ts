import { describe, expect, it } from "vitest"
import type { CodeBlock, MetricBlock, NoticeBlock, TextBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition, { countPost, formatHashtags, tidyCaption } from "./index.ts"
import { meta } from "./meta.ts"

const textOf = (blocks: ReadonlyArray<{ readonly kind: string }>): string => {
  const block = blocks[0]
  if (block?.kind === "text") return (block as TextBlock).text
  if (block?.kind === "code") return (block as CodeBlock).code
  throw new Error("the first block is not text or code")
}

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock | undefined =>
  blocks.find((block): block is NoticeBlock => block.kind === "notice")

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

describe("social-text", () => {
  it("declares the four inventory presets with exact categories and cross-listings", () => {
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([
      ["caption-formatter", "Caption Formatter", "social", []],
      ["hashtag-formatter", "Hashtag Formatter", "social", []],
      ["line-break-formatter", "Line Break Formatter", "social", []],
      ["social-character-counter", "Social Character Counter", "social", []],
    ])
    expect(meta.presets.find((preset) => preset.slug === "caption-formatter")?.locked).toEqual({
      mode: "caption",
      wrapAt: 0,
    })
    expect(meta.presets.find((preset) => preset.slug === "line-break-formatter")?.locked).toEqual({
      mode: "caption",
    })
    for (const preset of meta.presets) {
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
    expect(meta.output).toBe("text")
  })

  it("runs every preset default without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(4)
    expect(textOf(results[0]?.blocks ?? [])).toContain("Big news: our summer sale starts Friday!")
    expect(textOf(results[1]?.blocks ?? [])).toBe(
      "#SmallBusiness #HandmadeGoods #LocalShop #SummerSale",
    )
    const wrapped = textOf(results[2]?.blocks ?? [])
    expect(wrapped.split("\n").every((line) => Array.from(line).length <= 60)).toBe(true)
    expect(metricOf(results[3]?.blocks ?? []).value).toMatch(/^\d+ \/ 280$/u)
  })

  it("tidies spaces and punctuation while keeping paragraphs and line breaks", () => {
    expect(tidyCaption("  Hello ,  world .  \nNext   line\n\n\nKeep  this . ", 0)).toBe(
      "Hello, world.\nNext line\n\nKeep this.",
    )
    expect(tidyCaption("one", 0)).toBe("one")
    expect(tidyCaption("\n \n", 0)).toBe("")
  })

  it("reflows each paragraph to the requested width without cutting words", () => {
    expect(tidyCaption("alpha beta gamma delta", 10)).toBe("alpha beta\ngamma\ndelta")
    expect(tidyCaption("supercalifragilistic word", 8)).toBe("supercalifragilistic\nword")
    expect(
      tidyCaption("First paragraph with several words.\n\nSecond paragraph also has words.", 20),
    ).toBe("First paragraph with\nseveral words.\n\nSecond paragraph\nalso has words.")
    expect(tidyCaption("a\nb\nc", 0)).toBe("a\nb\nc")
  })

  it("formats hashtags in camel case and lowercase, removing duplicates and punctuation", () => {
    expect(formatHashtags("small business, local shop, SMALL business", "camel")).toEqual([
      "#SmallBusiness",
      "#LocalShop",
    ])
    expect(formatHashtags("#Summer #sale, SUMMER #SALE", "lower")).toEqual([
      "#summer",
      "#sale",
    ])
    expect(formatHashtags("hand-made, café owners", "camel")).toEqual([
      "#HandMade",
      "#CaféOwners",
    ])
    expect(formatHashtags(" ,  ", "camel")).toEqual([])
  })

  it("counts code points, words, hashtags, mentions and lines", () => {
    expect(countPost("Hi 👋 #One @two\nnext")).toEqual({
      characters: Array.from("Hi 👋 #One @two\nnext").length,
      words: 4,
      hashtags: 1,
      mentions: 1,
      lines: 2,
    })
    expect(countPost("")).toEqual({ characters: 0, words: 0, hashtags: 0, mentions: 0, lines: 0 })
  })

  it("reports the platform limit and the room left", () => {
    const result = computeWith(definition, {
      mode: "counter",
      platform: "x",
      text: "a".repeat(300),
    })
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Characters",
      value: "300 / 280",
      tone: "warn",
    })
    expect(result.primaryText).toContain("Over by 20 characters.")
    expect(result.blocks.some((block) => block.kind === "table")).toBe(true)
    expect(noticeOf(result.blocks)?.tone).toBe("warn")

    const roomy = computeWith(definition, { mode: "counter", platform: "linkedin", text: "hi" })
    expect(metricOf(roomy.blocks)).toMatchObject({
      value: "2 / 3,000",
      tone: "good",
      caption: "LinkedIn allows 3,000; 2,998 left.",
    })
  })

  it("returns readable notices for empty captions and hashtag lists", () => {
    const caption = computeWith(definition, { mode: "caption", text: "  \n " })
    expect(noticeOf(caption.blocks)?.tone).toBe("error")
    expect(caption.primaryText).toBeUndefined()

    const hashtags = computeWith(definition, { mode: "hashtags", text: ", ; " })
    expect(noticeOf(hashtags.blocks)?.tone).toBe("error")

    const emptyCounter = computeWith(definition, { mode: "counter", text: "" })
    expect(metricOf(emptyCounter.blocks).value).toBe("0 / 280")
  })
})
