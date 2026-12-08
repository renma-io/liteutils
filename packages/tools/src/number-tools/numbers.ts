export type WordStyle = "standard" | "cheque"
export type CurrencyKey = "USD" | "EUR" | "GBP" | "INR"

export class NumberInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "NumberInputError"
  }
}

const fail = (message: string): never => {
  throw new NumberInputError(message)
}

const ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
] as const

const TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
] as const

const SCALES = ["", "thousand", "million", "billion", "trillion", "quadrillion"] as const

const MAX_INTEGER = 999_999_999_999_999_999n

const CURRENCY_NAMES: Readonly<Record<CurrencyKey, readonly [string, string]>> = {
  USD: ["Dollar", "Dollars"],
  EUR: ["Euro", "Euros"],
  GBP: ["Pound", "Pounds"],
  INR: ["Rupee", "Rupees"],
}

const chunkWords = (chunk: number): string => {
  if (chunk === 0) return ""
  const parts: Array<string> = []
  const hundreds = Math.floor(chunk / 100)
  if (hundreds > 0) parts.push(`${ONES[hundreds] ?? "zero"} hundred`)
  const rest = chunk % 100
  if (rest > 0) {
    if (rest < 20) {
      parts.push(ONES[rest] ?? "zero")
    } else {
      const tens = TENS[Math.floor(rest / 10)] ?? ""
      const ones = rest % 10
      parts.push(ones === 0 ? tens : `${tens}-${ONES[ones] ?? "zero"}`)
    }
  }
  return parts.join(" ")
}

/** Lowercase English words for a whole number below one quintillion. */
export const integerToWords = (value: bigint): string => {
  if (value < 0n) return `minus ${integerToWords(-value)}`
  if (value > MAX_INTEGER) {
    fail("That number is larger than 999 quadrillion. Use a smaller value.")
  }
  if (value === 0n) return "zero"
  const groups: Array<string> = []
  let remaining = value
  let index = 0
  while (remaining > 0n) {
    const chunk = Number(remaining % 1000n)
    if (chunk > 0) {
      const scale = SCALES[index]
      if (scale === undefined) return fail("That number is too large to spell out.")
      groups.unshift(scale.length === 0 ? chunkWords(chunk) : `${chunkWords(chunk)} ${scale}`)
    }
    remaining /= 1000n
    index += 1
  }
  return groups.join(" ")
}

export interface ParsedNumber {
  readonly negative: boolean
  readonly integer: bigint
  readonly fraction: string
}

export const parseNumberText = (text: string): ParsedNumber => {
  const cleaned = text
    .trim()
    .replace(/,/gu, "")
    .replace(/^[$€£₹]\s*/u, "")
  if (cleaned.length === 0) fail("Enter a number first.")
  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/u.exec(cleaned)
  if (match === null) {
    return fail("Use digits with an optional decimal point, for example 1234.56.")
  }
  const sign = match[1] ?? ""
  const whole = match[2] ?? ""
  const fraction = match[3] ?? ""
  if (whole.length === 0 && fraction.length === 0) fail("Enter at least one digit.")
  if (whole.length > 18) fail("That number is larger than 999 quadrillion. Use a smaller value.")
  return {
    negative: sign === "-",
    integer: BigInt(whole.length === 0 ? "0" : whole),
    fraction,
  }
}

const digitWords = (digits: string): string =>
  digits
    .split("")
    .map((digit) => ONES[Number(digit)] ?? "zero")
    .join(" ")

/** Standard spelling: "one thousand two hundred thirty-four point five six". */
export const numberToWords = (text: string): string => {
  const parsed = parseNumberText(text)
  const words = integerToWords(parsed.integer)
  const fraction = parsed.fraction.length === 0 ? "" : ` point ${digitWords(parsed.fraction)}`
  return `${parsed.negative ? "minus " : ""}${words}${fraction}`
}

const titleCase = (words: string): string =>
  words
    .split(" ")
    .map((word) =>
      word
        .split("-")
        .map((part) => `${Array.from(part)[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
        .join("-"),
    )
    .join(" ")

/** Cheque spelling with a currency and a two-digit cents fraction. */
export const chequeWords = (text: string, currency: CurrencyKey): string => {
  const parsed = parseNumberText(text)
  if (parsed.negative) fail("A cheque amount cannot be negative.")
  if (parsed.fraction.length > 2) {
    fail("Use no more than two decimal places for a cheque amount.")
  }
  const cents = parsed.fraction.padEnd(2, "0")
  const names = CURRENCY_NAMES[currency]
  const unit = parsed.integer === 1n ? names[0] : names[1]
  return `${titleCase(integerToWords(parsed.integer))} ${unit} and ${cents}/100`
}
