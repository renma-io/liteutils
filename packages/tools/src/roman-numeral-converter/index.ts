import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const ROMAN_VALUES: ReadonlyArray<readonly [number, string]> = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
]

const toRoman = (value: number): string => {
  let rest = value
  let output = ""
  for (const [amount, numeral] of ROMAN_VALUES) {
    while (rest >= amount) {
      output += numeral
      rest -= amount
    }
  }
  return output
}

const fromRoman = (raw: string): number => {
  const text = raw.trim().toUpperCase()
  if (text.length === 0) throw new Error("Enter a Roman numeral.")
  const values: Record<string, number> = {
    I: 1,
    V: 5,
    X: 10,
    L: 50,
    C: 100,
    D: 500,
    M: 1000,
  }
  let total = 0
  let previous = 0
  for (let index = text.length - 1; index >= 0; index -= 1) {
    const character = text.charAt(index)
    const value = values[character]
    if (value === undefined) throw new Error(`"${character}" is not a Roman numeral.`)
    if (value < previous) total -= value
    else {
      total += value
      previous = value
    }
  }
  return total
}

export default defineCompute(meta, {
  compute: (values) => {
    const raw = values.value.trim()

    if (values.mode === "roman-to-number") {
      try {
        const value = fromRoman(raw)
        if (value < 1 || value > 3999) {
          return {
            blocks: [
              B.notice("error", "Check the Roman numeral.", "Roman numerals here cover 1 to 3999."),
            ],
          }
        }
        const canonical = toRoman(value)
        if (canonical !== raw.toUpperCase()) {
          return {
            blocks: [
              B.notice(
                "error",
                "Check the Roman numeral.",
                `That is not the standard form. ${value} is written ${canonical}.`,
              ),
            ],
          }
        }
        return {
          primaryText: String(value),
          blocks: [
            B.metric("Number", String(value), {
              caption: `${raw.toUpperCase()} in standard subtractive form`,
            }),
            B.stats([
              ["Direction", "Roman → number"],
              ["Range", "1–3999"],
              ["Standard form", "Yes"],
            ]),
          ],
        }
      } catch (cause) {
        return {
          blocks: [
            B.notice(
              "error",
              "Check the Roman numeral.",
              cause instanceof Error ? cause.message : "The Roman numeral could not be read.",
            ),
          ],
        }
      }
    }

    const match = /^\d+$/u.exec(raw)
    if (match === null) {
      return {
        blocks: [B.notice("error", "Check the number.", "Enter a whole number from 1 to 3999.")],
      }
    }
    const value = Number(raw)
    if (!Number.isSafeInteger(value) || value < 1 || value > 3999) {
      return {
        blocks: [B.notice("error", "Check the number.", "Roman numerals here cover 1 to 3999.")],
      }
    }
    const numeral = toRoman(value)

    return {
      primaryText: numeral,
      blocks: [
        B.metric("Roman numeral", numeral, {
          caption: `${value} in standard subtractive form`,
        }),
        B.stats([
          ["Direction", "Number → Roman"],
          ["Range", "1–3999"],
          ["Standard form", "Yes"],
        ]),
      ],
    }
  },
})
