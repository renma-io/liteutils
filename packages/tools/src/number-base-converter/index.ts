import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"

const digitValue = (character: string): number => DIGITS.indexOf(character.toLowerCase())

type ParseResult =
  | { readonly ok: true; readonly value: bigint }
  | { readonly ok: false; readonly message: string }

/** Copied from the frozen legacy base converter, including prefixes and separators. */
const parseBigInt = (raw: string, base: number): ParseResult => {
  let text = raw.trim().replaceAll("_", "").replaceAll(" ", "")
  if (text.length === 0) return { ok: false, message: "Enter a number to convert." }
  let negative = false
  if (text.startsWith("-")) {
    negative = true
    text = text.slice(1)
  } else if (text.startsWith("+")) {
    text = text.slice(1)
  }
  if (text.length === 0) return { ok: false, message: "Enter the digits after the sign." }

  const prefix = text.slice(0, 2).toLowerCase()
  if (
    (base === 16 && prefix === "0x") ||
    (base === 2 && prefix === "0b") ||
    (base === 8 && prefix === "0o")
  ) {
    text = text.slice(2)
  }
  if (text.length === 0) return { ok: false, message: "Enter the digits after the prefix." }

  let result = 0n
  const radix = BigInt(base)
  for (const character of text) {
    const digit = digitValue(character)
    if (digit < 0 || digit >= base) {
      return { ok: false, message: `"${character}" is not a digit in base ${base}.` }
    }
    result = result * radix + BigInt(digit)
  }
  return { ok: true, value: negative ? -result : result }
}

const formatBigInt = (value: bigint, base: number): string => {
  if (value === 0n) return "0"
  const negative = value < 0n
  let rest = negative ? -value : value
  const radix = BigInt(base)
  let output = ""
  while (rest > 0n) {
    const digit = Number(rest % radix)
    output = (DIGITS[digit] ?? "0") + output
    rest /= radix
  }
  return negative ? `-${output}` : output
}

export default defineCompute(meta, {
  compute: (values) => {
    const { fromBase, toBase } = values
    if (!Number.isInteger(fromBase) || fromBase < 2 || fromBase > 36) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the from base.",
            "The from base must be a whole number between 2 and 36.",
          ),
        ],
      }
    }
    if (!Number.isInteger(toBase) || toBase < 2 || toBase > 36) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the to base.",
            "The to base must be a whole number between 2 and 36.",
          ),
        ],
      }
    }

    const raw = values.value
    const parsed = parseBigInt(raw, fromBase)
    if (!parsed.ok) {
      return {
        blocks: [B.notice("error", "That number could not be converted.", parsed.message)],
      }
    }

    const output = formatBigInt(parsed.value, toBase)
    const answer = `${raw.trim()} (base ${fromBase}) = ${output} (base ${toBase})`
    const bases = [2, 8, 10, 16]
    if (!bases.includes(toBase)) {
      bases.push(toBase)
      bases.sort((left, right) => left - right)
    }
    return {
      primaryText: answer,
      blocks: [
        B.metric("Converted", output, {
          caption: `${raw.trim()} in base ${fromBase} → base ${toBase}`,
        }),
        B.table(
          [{ label: "Base" }, { label: "Value", align: "end" }],
          bases.map((base) => [`Base ${base}`, formatBigInt(parsed.value, base)]),
          { csvName: "base-conversions.csv", title: "Common bases" },
        ),
      ],
    }
  },
})
