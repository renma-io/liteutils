import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const MAX_COUNT = 12
const MAX_VALUE = 10n ** 12n
const ZERO = 0n
const ONE = 1n

const abs = (value: bigint): bigint => (value < ZERO ? -value : value)

const gcd = (left: bigint, right: bigint): bigint => {
  let a = abs(left)
  let b = abs(right)
  while (b !== ZERO) {
    const next = a % b
    a = b
    b = next
  }
  return a
}

const lcm = (left: bigint, right: bigint): bigint => {
  if (left === ZERO || right === ZERO) return ZERO
  return abs((left / gcd(left, right)) * right)
}

const parseNumbers = (raw: string): ReadonlyArray<bigint> => {
  if (raw.length > 500) throw new Error("Keep the list under 500 characters.")
  const tokens = raw
    .trim()
    .split(/[\s,]+/u)
    .filter((token) => token.length > 0)
  if (tokens.length === 0) throw new Error("Enter at least one whole number.")
  if (tokens.length > MAX_COUNT) throw new Error(`Use at most ${MAX_COUNT} numbers.`)
  return tokens.map((token) => {
    if (!/^[+-]?\d+$/u.test(token)) {
      throw new Error(`"${token}" is not a whole number.`)
    }
    const value = BigInt(token)
    if (abs(value) > MAX_VALUE) {
      throw new Error(`"${token}" is larger than 1,000,000,000,000.`)
    }
    return value
  })
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const numbers = parseNumbers(values.numbers)
      let runningGcd = ZERO
      let runningLcm = ONE
      const rows: Array<ReadonlyArray<string>> = []
      for (const number of numbers) {
        runningGcd = gcd(runningGcd, number)
        runningLcm = lcm(runningLcm, number)
        rows.push([number.toString(), runningGcd.toString(), runningLcm.toString()])
      }
      if (runningGcd === ZERO && runningLcm === ZERO) {
        throw new Error("At least one number must be non-zero.")
      }
      const largest = numbers.reduce((best, value) => (abs(value) > abs(best) ? value : best), ZERO)
      return {
        primaryText: runningGcd.toString(),
        blocks: [
          B.metric("GCD", runningGcd.toString(), {
            caption: `${numbers.length} ${numbers.length === 1 ? "number" : "numbers"} · greatest common divisor`,
          }),
          B.stats([
            ["LCM", runningLcm.toString()],
            ["Inputs", numbers.map((value) => value.toString()).join(", ")],
            ["Coprime", runningGcd === ONE ? "Yes" : "No"],
            ["Largest input", abs(largest).toString()],
            ["LCM digits", fmt.number(runningLcm.toString().length, 0)],
          ]),
          B.table(
            [
              { label: "Number", align: "end" },
              { label: "Running GCD", align: "end" },
              { label: "Running LCM", align: "end" },
            ],
            rows,
            { title: "How each number changes the pair", csvName: "gcd-lcm.csv" },
          ),
          B.notice(
            "info",
            "Signs and zero.",
            "Negative numbers are read by absolute value. A zero with another number keeps the GCD at the other number and makes the LCM zero.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the number list.",
            cause instanceof Error ? cause.message : "The GCD and LCM could not be calculated.",
          ),
        ],
      }
    }
  },
})
