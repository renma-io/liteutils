import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const MIN_VALUE = 1e-12
const MAX_VALUE = 1e15
const MIN_BASE = 0.0001
const MAX_BASE = 1_000_000

const baseFor = (kind: string, custom: number): number =>
  kind === "common" ? 10 : kind === "natural" ? Math.E : kind === "binary" ? 2 : custom

const labelFor = (kind: string, base: number): string =>
  kind === "common"
    ? "log₁₀"
    : kind === "natural"
      ? "ln"
      : kind === "binary"
        ? "log₂"
        : `log_${fmt.number(base, 6)}`

export default defineCompute(meta, {
  compute: (values) => {
    try {
      if (!Number.isFinite(values.value) || values.value <= 0) {
        throw new Error("The value must be greater than zero.")
      }
      if (values.value < MIN_VALUE || values.value > MAX_VALUE) {
        throw new Error("Use a value between 1e-12 and 1e15.")
      }
      const base = baseFor(values.kind, values.base)
      if (!Number.isFinite(base) || base <= 0)
        throw new Error("The base must be greater than zero.")
      if (base === 1) throw new Error("A logarithm base cannot be 1.")
      if (base < MIN_BASE || base > MAX_BASE) {
        throw new Error("Use a custom base between 0.0001 and 1,000,000.")
      }
      const result = Math.log(values.value) / Math.log(base)
      if (!Number.isFinite(result)) throw new Error("That logarithm could not be calculated.")
      const label = labelFor(values.kind, base)
      const check = base ** result
      return {
        primaryText: fmt.number(result, 10),
        blocks: [
          B.metric("Logarithm", fmt.number(result, 10), {
            caption: `${label}(${fmt.number(values.value, 10)})`,
          }),
          B.stats([
            ["Base", fmt.number(base, 10)],
            ["Value", fmt.number(values.value, 10)],
            ["Natural log", fmt.number(Math.log(values.value), 10)],
            ["Base-10 log", fmt.number(Math.log10(values.value), 10)],
            ["Exponential check", fmt.number(check, 10)],
          ]),
          B.table(
            [
              { label: "Power", align: "end" },
              { label: "Base ^ power", align: "end" },
              { label: "Logarithm", align: "end" },
            ],
            [0, 1, 2, 3, 4, 5, 6].map((power) => [
              fmt.number(power, 0),
              fmt.number(base ** power, 10),
              fmt.number(power, 0),
            ]),
            { title: "Powers of the base and their logarithms", csvName: "logarithms.csv" },
          ),
          B.notice(
            "info",
            "Positive values and a base other than 1.",
            "A real logarithm needs a positive value and a positive base other than 1. The caps keep extreme pasted exponents from producing unusable output.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the logarithm.",
            cause instanceof Error ? cause.message : "The logarithm could not be calculated.",
          ),
        ],
      }
    }
  },
})
