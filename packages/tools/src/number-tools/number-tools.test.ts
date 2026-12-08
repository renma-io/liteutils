import { describe, expect, it } from "vitest"
import type { NoticeBlock, TextBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { chequeWords, integerToWords, numberToWords, parseNumberText } from "./numbers.ts"

const textOf = (blocks: ReadonlyArray<{ readonly kind: string }>): string => {
  const block = blocks[0]
  if (block?.kind !== "text") throw new Error("the first block is not text")
  return (block as TextBlock).text
}

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock | undefined =>
  blocks.find((block): block is NoticeBlock => block.kind === "notice")

describe("number-tools", () => {
  it("declares the two inventory presets with exact categories and cross-listings", () => {
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([
      ["amount-in-words", "Amount in Words (Cheque Writer)", "utilities", ["business"]],
      ["number-to-words", "Number to Words", "utilities", []],
    ])
    expect(meta.presets.find((preset) => preset.slug === "amount-in-words")).toMatchObject({
      locked: { style: "cheque" },
    })
    expect(meta.presets.find((preset) => preset.slug === "number-to-words")).toMatchObject({
      locked: { style: "standard" },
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
    expect(results).toHaveLength(2)
    expect(textOf(results[0]?.blocks ?? [])).toBe(
      "One Thousand Two Hundred Thirty-Four Dollars and 56/100",
    )
    expect(textOf(results[1]?.blocks ?? [])).toBe("one thousand two hundred thirty-four")
  })

  it("spells integers across every scale boundary", () => {
    expect(integerToWords(0n)).toBe("zero")
    expect(integerToWords(1n)).toBe("one")
    expect(integerToWords(19n)).toBe("nineteen")
    expect(integerToWords(20n)).toBe("twenty")
    expect(integerToWords(21n)).toBe("twenty-one")
    expect(integerToWords(100n)).toBe("one hundred")
    expect(integerToWords(101n)).toBe("one hundred one")
    expect(integerToWords(999n)).toBe("nine hundred ninety-nine")
    expect(integerToWords(1000n)).toBe("one thousand")
    expect(integerToWords(1001n)).toBe("one thousand one")
    expect(integerToWords(1_234_567n)).toBe(
      "one million two hundred thirty-four thousand five hundred sixty-seven",
    )
    expect(integerToWords(-42n)).toBe("minus forty-two")
    expect(() => integerToWords(1_000_000_000_000_000_000n)).toThrow(/999 quadrillion/u)
  })

  it("handles decimals, signs and grouped digits", () => {
    expect(parseNumberText("1,234.56")).toEqual({
      negative: false,
      integer: 1234n,
      fraction: "56",
    })
    expect(parseNumberText("$12.5")).toEqual({ negative: false, integer: 12n, fraction: "5" })
    expect(parseNumberText(".5")).toEqual({ negative: false, integer: 0n, fraction: "5" })
    expect(numberToWords("1234.56")).toBe("one thousand two hundred thirty-four point five six")
    expect(numberToWords("-0.25")).toBe("minus zero point two five")
    expect(() => numberToWords("abc")).toThrow(/Use digits/u)
    expect(() => numberToWords(" ")).toThrow(/Enter a number/u)
  })

  it("writes cheque amounts with the right currency and cents", () => {
    expect(chequeWords("1234.56", "USD")).toBe(
      "One Thousand Two Hundred Thirty-Four Dollars and 56/100",
    )
    expect(chequeWords("1", "EUR")).toBe("One Euro and 00/100")
    expect(chequeWords("0.5", "INR")).toBe("Zero Rupees and 50/100")
    expect(chequeWords("2.1", "GBP")).toBe("Two Pounds and 10/100")
    expect(() => chequeWords("-1", "USD")).toThrow(/cannot be negative/u)
    expect(() => chequeWords("1.234", "USD")).toThrow(/two decimal places/u)
  })

  it("returns notices for empty and oversized values", () => {
    const empty = computeWith(definition, { style: "standard", value: "" })
    expect(noticeOf(empty.blocks)?.tone).toBe("error")
    const huge = computeWith(definition, { style: "standard", value: "1".repeat(19) })
    expect(noticeOf(huge.blocks)?.body).toContain("999 quadrillion")
  })
})
