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
  const block = blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice block")
  return block as NoticeBlock
}

describe("text-redactor", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      [
        "Redacted 4 matches",
        "email 1 · phone 1 · card 1 · name 1",
        "",
        "[name] can be reached at [email] or [phone].",
        "Card on file: [card].",
      ].join("\n"),
    )
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "text",
      fileName: "redacted.txt",
      code: "[name] can be reached at [email] or [phone].\nCard on file: [card].",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Matches", value: "4" },
      { label: "Emails", value: "1" },
      { label: "Phones", value: "1" },
      { label: "Cards", value: "1" },
      { label: "Names", value: "1" },
    ])
  })

  it("honours each toggle independently", () => {
    const emailOnly = computeWith(definition, {
      text: "Ada Lovelace ada@example.com +1 202 555 0147 4111 1111 1111 1111",
      redactPhones: false,
      redactCards: false,
      redactNames: false,
    })
    expect(emailOnly.primaryText).toContain(
      "Ada Lovelace [email] +1 202 555 0147 4111 1111 1111 1111",
    )
    expect(statsOf(emailOnly.blocks).items).toEqual([
      { label: "Matches", value: "1" },
      { label: "Emails", value: "1" },
      { label: "Phones", value: "0" },
      { label: "Cards", value: "0" },
      { label: "Names", value: "0" },
    ])

    const untouched = computeWith(definition, {
      text: "ada@example.com",
      redactEmails: false,
      redactPhones: false,
      redactCards: false,
      redactNames: false,
    })
    expect(untouched.primaryText).toBe(
      ["Redacted 0 matches", "email 0 · phone 0 · card 0 · name 0", "", "ada@example.com"].join(
        "\n",
      ),
    )
  })

  it("redacts titles, skips sentence starter stopwords and keeps unmatched text", () => {
    const result = computeWith(definition, {
      text: [
        "Dr Grace Hopper signed off.",
        "The project shipped.",
        "Ada Lovelace and Alan Turing agreed.",
      ].join("\n"),
      redactEmails: false,
      redactPhones: false,
      redactCards: false,
    })
    expect(result.primaryText).toContain("[name] signed off.")
    expect(result.primaryText).toContain("The project shipped.")
    expect(result.primaryText).toContain("[name] and [name] agreed.")
    expect(statsOf(result.blocks).items[4]).toEqual({ label: "Names", value: "3" })
  })

  it("keeps dates and dotted IP addresses while redacting real phone numbers", () => {
    const result = computeWith(definition, {
      text: "Date 2026-01-15, host 192.168.0.1, phone +44 20 7946 0958.",
      redactEmails: false,
      redactCards: false,
      redactNames: false,
    })
    expect(result.primaryText).toContain("Date 2026-01-15")
    expect(result.primaryText).toContain("host 192.168.0.1")
    expect(result.primaryText).toContain("phone [phone].")
    expect(statsOf(result.blocks).items[2]).toEqual({ label: "Phones", value: "1" })
  })

  it("only treats a 13 to 19 digit run as a card", () => {
    const result = computeWith(definition, {
      text: "Short 1234 5678 9012 and card 4111-1111-1111-1111.",
      redactEmails: false,
      redactPhones: false,
      redactNames: false,
    })
    expect(result.primaryText).toContain("Short 1234 5678 9012")
    expect(result.primaryText).toContain("card [card].")
    expect(statsOf(result.blocks).items[3]).toEqual({ label: "Cards", value: "1" })
  })

  it("rejects empty text with a readable notice", () => {
    const result = computeWith(definition, { text: "   \n" })
    expect(result.primaryText).toBeUndefined()
    expect(noticeOf(result.blocks)).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("text-redactor has no legacyOptions")
    expect(legacyOptions({}, "text-redactor")).toEqual({
      redactEmails: true,
      redactPhones: true,
      redactCards: true,
      redactNames: true,
    })
    expect(
      legacyOptions(
        {
          redactEmails: "false",
          redactPhones: "off",
          redactCards: "0",
          redactNames: "true",
        },
        "text-redactor",
      ),
    ).toEqual({
      redactEmails: false,
      redactPhones: false,
      redactCards: false,
      redactNames: true,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "text-redactor",
      name: "Text Redactor",
      category: "security",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.redactEmails).toMatchObject({ type: "toggle", default: true })
  })
})
