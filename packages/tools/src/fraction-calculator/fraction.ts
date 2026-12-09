/**
 * Exact rational arithmetic for integers, fractions, mixed numbers and finite
 * decimals. Inputs are parsed from their decimal spelling, so `0.1` becomes
 * 1/10 rather than the nearest binary float.
 */

export interface Rational {
  readonly num: bigint
  readonly den: bigint
}

export type Operation = "add" | "subtract" | "multiply" | "divide"

const LIMIT = 10n ** 12n
const ZERO = 0n
const ONE = 1n
const TEN = 10n

const abs = (value: bigint): bigint => (value < ZERO ? -value : value)

export const gcd = (left: bigint, right: bigint): bigint => {
  let a = abs(left)
  let b = abs(right)
  while (b !== ZERO) {
    const next = a % b
    a = b
    b = next
  }
  return a
}

const reduce = (num: bigint, den: bigint): Rational => {
  if (den === ZERO) throw new Error("A denominator cannot be zero.")
  const divisor = gcd(num, den) || ONE
  const sign = den < ZERO ? -ONE : ONE
  return { num: (num / divisor) * sign, den: (den / divisor) * sign }
}

const checkSize = (value: bigint, label: string): bigint => {
  if (abs(value) > LIMIT) throw new Error(`${label} must be at most 1,000,000,000,000 in size.`)
  return value
}

const powerOfTen = (exponent: number): bigint => TEN ** BigInt(exponent)

const parseDecimal = (sign: string, digits: string, scale: number, exponent: number): Rational => {
  if (digits.length > 16) throw new Error("Use at most 16 digits in a number.")
  if (!Number.isInteger(exponent) || Math.abs(exponent) > 12) {
    throw new Error("Use a decimal exponent between -12 and 12.")
  }
  let num = checkSize(BigInt(digits || "0"), "The numerator")
  let den = powerOfTen(scale)
  if (exponent > 0) num *= powerOfTen(exponent)
  else if (exponent < 0) den *= powerOfTen(-exponent)
  if (sign === "-") num = -num
  return reduce(checkSize(num, "The numerator"), checkSize(den, "The denominator"))
}

export const parseRational = (raw: string): Rational => {
  const text = raw.trim()
  if (text.length === 0) throw new Error("Enter a number, fraction or mixed number.")
  if (text.length > 32) throw new Error("Keep the number under 32 characters.")

  const mixed = /^([+-]?)(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/u.exec(text)
  if (mixed !== null) {
    const sign = mixed[1] === "-" ? -ONE : ONE
    const whole = BigInt(mixed[2] ?? "0")
    const numerator = BigInt(mixed[3] ?? "0")
    const denominator = BigInt(mixed[4] ?? "0")
    checkSize(whole, "The whole number")
    checkSize(numerator, "The numerator")
    checkSize(denominator, "The denominator")
    if (denominator === ZERO) throw new Error("A denominator cannot be zero.")
    return reduce(sign * (whole * denominator + numerator), denominator)
  }

  const integer = /^([+-]?)(\d+)$/u.exec(text)
  if (integer !== null) {
    const num = checkSize(BigInt(`${integer[2] ?? "0"}`), "The number")
    return { num: integer[1] === "-" ? -num : num, den: ONE }
  }

  const decimal = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/u.exec(text)
  if (decimal !== null) {
    const fraction = decimal[3] ?? decimal[4] ?? ""
    const digits = `${decimal[2] ?? ""}${fraction}`
    const exponent = decimal[5] === undefined ? 0 : Number(decimal[5])
    return parseDecimal(decimal[1] ?? "", digits, fraction.length, exponent)
  }

  throw new Error(
    "Use an integer, a fraction such as 3/4, a mixed number such as 1 1/2, or a decimal.",
  )
}

export const apply = (a: Rational, b: Rational, operation: Operation): Rational => {
  switch (operation) {
    case "add":
      return reduce(a.num * b.den + b.num * a.den, a.den * b.den)
    case "subtract":
      return reduce(a.num * b.den - b.num * a.den, a.den * b.den)
    case "multiply":
      return reduce(a.num * b.num, a.den * b.den)
    case "divide":
      if (b.num === ZERO) throw new Error("Division by zero is not defined.")
      return reduce(a.num * b.den, a.den * b.num)
    default: {
      const exhaustive: never = operation
      return exhaustive
    }
  }
}

export const fractionText = (value: Rational): string =>
  value.den === ONE ? value.num.toString() : `${value.num}/${value.den}`

export const mixedText = (value: Rational): string => {
  if (value.den === ONE) return value.num.toString()
  const magnitude = abs(value.num)
  if (magnitude <= value.den) return fractionText(value)
  const whole = magnitude / value.den
  const remainder = magnitude % value.den
  const sign = value.num < ZERO ? "-" : ""
  return remainder === ZERO ? `${sign}${whole}` : `${sign}${whole} ${remainder}/${value.den}`
}

const formatScaled = (scaled: bigint, places: number): string => {
  const text = scaled.toString().padStart(places + 1, "0")
  const whole = text.slice(0, text.length - places)
  const fraction = text.slice(text.length - places).replace(/0+$/u, "")
  return fraction.length === 0 ? whole : `${whole}.${fraction}`
}

/** A decimal preview rounded to 12 places. The fraction stays the exact answer. */
export const decimalText = (value: Rational, places = 12): string => {
  const negative = value.num < ZERO
  const magnitude = abs(value.num)
  const scale = powerOfTen(places)
  const scaled = magnitude * scale
  let quotient = scaled / value.den
  const remainder = scaled % value.den
  if (remainder * 2n >= value.den) quotient += ONE
  const text = formatScaled(quotient, places)
  return negative && text !== "0" ? `-${text}` : text
}

export const operationSymbol = (operation: Operation): string => {
  switch (operation) {
    case "add":
      return "+"
    case "subtract":
      return "−"
    case "multiply":
      return "×"
    case "divide":
      return "÷"
    default: {
      const exhaustive: never = operation
      return exhaustive
    }
  }
}
