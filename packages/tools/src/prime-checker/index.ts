import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const CAP = 1_000_000_000_000

const factorize = (value: number): ReadonlyArray<number> => {
  let rest = value
  const factors: Array<number> = []
  while (rest % 2 === 0) {
    factors.push(2)
    rest /= 2
  }
  for (let candidate = 3; candidate * candidate <= rest; candidate += 2) {
    while (rest % candidate === 0) {
      factors.push(candidate)
      rest /= candidate
    }
  }
  if (rest > 1) factors.push(rest)
  return factors
}

const factorText = (factors: ReadonlyArray<number>): string => {
  if (factors.length === 0) return "None"
  const counts = new Map<number, number>()
  for (const factor of factors) counts.set(factor, (counts.get(factor) ?? 0) + 1)
  return [...counts.entries()]
    .map(([factor, count]) => (count === 1 ? String(factor) : `${factor}^${count}`))
    .join(" × ")
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const n = values.n
      if (!Number.isFinite(n)) throw new Error("Enter a finite whole number.")
      if (!Number.isInteger(n)) throw new Error("Primality is defined for whole numbers only.")
      if (Math.abs(n) > CAP) {
        throw new Error(`This page checks numbers up to ${fmt.number(CAP, 0)} in size.`)
      }
      const positive = n > 1
      const factors = positive ? factorize(n) : []
      const prime = positive && factors.length === 1 && factors[0] === n
      const absolute = Math.abs(n)
      return {
        primaryText: prime ? "prime" : "not prime",
        blocks: [
          B.metric(prime ? "Prime" : "Not prime", fmt.number(n, 0), {
            caption: prime
              ? `${fmt.number(n, 0)} has no divisor below its square root`
              : `${fmt.number(n, 0)} is not a prime number`,
            tone: prime ? "good" : "neutral",
          }),
          B.stats([
            ["Number", fmt.number(n, 0)],
            [
              "Smallest factor",
              prime ? "None" : factors[0] === undefined ? "None" : String(factors[0]),
            ],
            ["Factorisation", prime || factors.length === 0 ? "None" : factorText(factors)],
            ["Square root", positive ? fmt.number(Math.sqrt(n), 6) : "Not real"],
            ["Distinct prime factors", fmt.number(new Set(factors).size, 0)],
          ]),
          B.table(
            [
              { label: "Divisor", align: "end" },
              { label: "Remainder", align: "end" },
              { label: "Divides evenly", align: "end" },
            ],
            [2, 3, 5, 7, 11, 13].map((divisor) => {
              const remainder = absolute % divisor
              return [String(divisor), String(remainder), remainder === 0 ? "Yes" : "No"]
            }),
            { title: "Small divisors", csvName: "prime-checks.csv" },
          ),
          B.notice(
            "info",
            "A deterministic test.",
            "The page checks every candidate up to the square root, so a Prime answer is exact, not probabilistic. One trillion is the input cap.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the number.",
            cause instanceof Error ? cause.message : "The number could not be checked.",
          ),
        ],
      }
    }
  },
})
