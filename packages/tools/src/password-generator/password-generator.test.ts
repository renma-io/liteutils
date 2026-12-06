import { describe, expect, it } from "vitest"
import type { StatsBlock, TextBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { WORD_LIST } from "./words.ts"

const UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
const LOWERCASE = "abcdefghijklmnopqrstuvwxyz"
const DIGITS = "0123456789"
const SYMBOLS = "!@#$%^&*()-_=+[]{};:,.<>?/~"
const AMBIGUOUS = new Set(["I", "l", "1", "O", "0", "o"])

const textOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TextBlock => {
  const block = blocks[0]
  if (block?.kind !== "text") throw new Error("the first block is not text")
  return block as TextBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

describe("password-generator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition, { random: () => 0.5 })
    expect(results).toHaveLength(2)
    const password = results[0]
    const passphrase = results[1]
    if (password === undefined || passphrase === undefined) {
      throw new Error("a preset produced no result")
    }

    expect(password.primaryText).toHaveLength(20)
    for (const character of password.primaryText ?? "") {
      expect(`${UPPERCASE}${LOWERCASE}${DIGITS}${SYMBOLS}`).toContain(character)
    }
    expect(textOf(password.blocks)).toMatchObject({
      kind: "text",
      text: password.primaryText,
      mono: true,
    })
    expect(statsOf(password.blocks).items).toEqual([
      { label: "Length", value: "20 characters" },
      { label: "Character sets", value: "uppercase, lowercase, digits, symbols" },
      { label: "Pool", value: "89 symbols" },
      { label: "Entropy", value: "129.5 bits (very strong)" },
    ])

    const words = (passphrase.primaryText ?? "").split("-")
    expect(words).toHaveLength(4)
    expect(words.every((word) => WORD_LIST.includes(word))).toBe(true)
    expect(statsOf(passphrase.blocks).items).toEqual([
      { label: "Words", value: "4" },
      { label: "Word list", value: "200 words" },
      { label: "Entropy", value: "30.6 bits (weak)" },
      { label: "Separator", value: '"-"' },
      { label: "Style", value: "Lowercase" },
    ])
  })

  it("uses the same four words when the random source is constant", () => {
    const result = computeWith(
      definition,
      { mode: "passphrase", words: 4, separator: "-", capitalize: false },
      { random: () => 0.5 },
    )

    const word = WORD_LIST[100]
    if (word === undefined) throw new Error("the word list is too short")
    expect(result.primaryText).toBe([word, word, word, word].join("-"))
  })

  it("generates only the selected character set", () => {
    const result = computeWith(
      definition,
      {
        mode: "password",
        length: 8,
        uppercase: false,
        lowercase: false,
        digits: true,
        symbols: false,
        excludeAmbiguous: false,
      },
      { random: () => 0.5 },
    )

    expect(result.primaryText).toMatch(/^\d{8}$/u)
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Length", value: "8 characters" },
      { label: "Character sets", value: "digits" },
      { label: "Pool", value: "10 symbols" },
      { label: "Entropy", value: "26.6 bits (weak)" },
    ])
  })

  it("removes ambiguous characters from the password pool", () => {
    const result = computeWith(
      definition,
      { mode: "password", length: 64, excludeAmbiguous: true },
      { random: () => 0.25 },
    )

    for (const character of result.primaryText ?? "") {
      expect(AMBIGUOUS.has(character)).toBe(false)
    }
    expect(statsOf(result.blocks).items[2]).toEqual({ label: "Pool", value: "83 symbols" })
    expect(statsOf(result.blocks).items[3]).toEqual({
      label: "Entropy",
      value: "408.0 bits (very strong)",
    })
  })

  it("capitalizes and joins a passphrase without a separator", () => {
    const result = computeWith(
      definition,
      { mode: "passphrase", words: 6, separator: "", capitalize: true },
      { random: () => 0.5 },
    )

    expect(result.primaryText).toBe("Meadow".repeat(6))
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Words", value: "6" },
      { label: "Word list", value: "200 words" },
      { label: "Entropy", value: "45.9 bits (fair)" },
      { label: "Separator", value: "(none)" },
      { label: "Style", value: "Capitalized" },
    ])
  })

  it("returns a notice when no character set is selected", () => {
    const result = computeWith(definition, {
      mode: "password",
      uppercase: false,
      lowercase: false,
      digits: false,
      symbols: false,
    })

    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Choose at least one character set.",
    })
  })

  it("maps every legacy option for both old slugs", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("password-generator has no legacyOptions")

    expect(legacyOptions({}, "password-generator")).toEqual({
      mode: "password",
      length: 20,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      excludeAmbiguous: false,
    })
    expect(
      legacyOptions(
        {
          length: "32",
          uppercase: "false",
          lowercase: "on",
          digits: "true",
          symbols: "0",
          excludeAmbiguous: "true",
        },
        "password-generator",
      ),
    ).toEqual({
      mode: "password",
      length: 32,
      uppercase: false,
      lowercase: true,
      digits: true,
      symbols: false,
      excludeAmbiguous: true,
    })
    expect(legacyOptions({ length: "1000" }, "password-generator")).toMatchObject({ length: 256 })
    expect(legacyOptions({ length: "2" }, "password-generator")).toMatchObject({ length: 4 })

    expect(legacyOptions({}, "passphrase-generator")).toEqual({
      mode: "passphrase",
      words: 4,
      separator: "-",
      capitalize: false,
    })
    expect(
      legacyOptions({ words: "6", separator: " ", capitalize: "true" }, "passphrase-generator"),
    ).toEqual({ mode: "passphrase", words: 6, separator: " ", capitalize: true })
    expect(legacyOptions({ words: "99" }, "passphrase-generator")).toMatchObject({ words: 16 })
    expect(legacyOptions({ words: "1" }, "passphrase-generator")).toMatchObject({ words: 2 })
  })

  it("ships both presets with complete copy and locked modes", () => {
    expect(definition.meta).toBe(meta)
    expect(meta.nondeterministic).toBe(true)
    expect(meta.layout).toBe("hero")
    expect(meta.output).toBe("text")
    expect(meta.presets).toHaveLength(2)

    const password = meta.presets[0]
    expect(password).toMatchObject({
      slug: "password-generator",
      name: "Password Generator",
      category: "security",
      featured: true,
      locked: { mode: "password" },
    })
    const passphrase = meta.presets[1]
    expect(passphrase).toMatchObject({
      slug: "passphrase-generator",
      name: "Passphrase Generator",
      category: "security",
      featured: true,
      locked: { mode: "passphrase" },
    })
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "password" })
    expect(meta.fields.length).toMatchObject({
      type: "number",
      default: 20,
      min: 4,
      max: 256,
    })
    expect(meta.fields.words).toMatchObject({ type: "number", default: 4, min: 2, max: 16 })
    expect(meta.fields.separator).toMatchObject({ type: "text", default: "-" })
    expect(meta.fields.uppercase).toMatchObject({
      type: "toggle",
      default: true,
      visibleWhen: { field: "mode", is: ["password"] },
    })
    expect(meta.fields.capitalize).toMatchObject({
      type: "toggle",
      default: false,
      visibleWhen: { field: "mode", is: ["passphrase"] },
    })
  })
})
