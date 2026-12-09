import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const CAP = 1000

const factorial = (n: number): bigint => {
  let result = 1n
  for (let value = 2n; value <= BigInt(n); value += 1n) result *= value
  return result
}

const grouped = (text: string): string => text.replace(/\B(?=(\d{3})+(?!\d))/gu, ",")

const scientific = (text: string): string => {
  if (text.length <= 10) return grouped(text)
  const first = text.slice(0, 10)
  return `${first.charAt(0)}.${first.slice(1)} × 10^${text.length - 1}`
}

const trailingZeros = (n: number): number => {
  let count = 0
  let divisor = 5
  while (divisor <= n) {
    count += Math.floor(n / divisor)
    divisor *= 5
  }
  return count
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const n = values.n
      if (!Number.isFinite(n)) throw new Error("Enter a whole number.")
      if (!Number.isInteger(n)) throw new Error("Factorial is defined for whole numbers only.")
      if (n < 0) throw new Error("Factorial is not defined for negative numbers.")
      if (n > CAP)
        throw new Error(
          `This page stops at ${fmt.number(CAP, 0)} to keep the exact result manageable.`,
        )
      const exact = factorial(n).toString()
      const digits = exact.length
      const zeros = trailingZeros(n)
      const preview = scientific(exact)
      const small = digits <= 21
      const tableRows = Array.from({ length: Math.min(n, 10) + 1 }, (_, value) => [
        `${value}!`,
        grouped(factorial(value).toString()),
      ])
      return {
        primaryText: exact,
        blocks: [
          B.metric(`${fmt.number(n, 0)}!`, small ? grouped(exact) : `≈ ${preview}`, {
            caption: `${fmt.number(digits, 0)} digits · ${fmt.number(zeros, 0)} trailing ${zeros === 1 ? "zero" : "zeros"}`,
          }),
          B.stats([
            ["Digits", fmt.number(digits, 0)],
            ["Trailing zeros", fmt.number(zeros, 0)],
            ["Scientific", preview],
            ["Input cap", `${fmt.number(CAP, 0)}!`],
          ]),
          B.code("text", exact, { fileName: `factorial-${n}.txt` }),
          B.table([{ label: "n" }, { label: "n!", align: "end" }], tableRows, {
            title: n <= 10 ? "Factorials up to n" : "The first ten factorials",
            csvName: "factorials.csv",
          }),
          B.notice(
            "info",
            "Exact integer arithmetic.",
            "Every digit is computed with integers, not floating point. The 1,000 cap keeps the page responsive and the result readable.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check n.",
            cause instanceof Error ? cause.message : "The factorial could not be calculated.",
          ),
        ],
      }
    }
  },
})
