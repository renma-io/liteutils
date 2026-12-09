import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { evaluate } from "../_shared/expression.ts"

const format = (raw: number, precision: number): string => {
  const value = Object.is(raw, -0) ? 0 : raw
  if (!Number.isFinite(value)) throw new Error("The result is not a finite number.")
  if (value !== 0 && (Math.abs(value) >= 1e15 || Math.abs(value) < 1e-9)) {
    return value.toExponential(Math.min(precision, 12))
  }
  return fmt.number(value, precision)
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const value = evaluate(values.expression, { angle: values.angle })
      const formatted = format(value, values.precision)
      return {
        primaryText: formatted,
        blocks: [
          B.metric("Result", formatted, {
            caption: `${values.angle === "deg" ? "Degrees" : "Radians"} · ${fmt.number(values.precision, 0)} decimal places`,
          }),
          B.stats([
            ["Angle mode", values.angle === "deg" ? "Degrees" : "Radians"],
            ["Decimal places", fmt.number(values.precision, 0)],
            ["Scientific", value === 0 ? "0" : value.toExponential(Math.min(values.precision, 12))],
            ["Sign", value < 0 ? "Negative" : value > 0 ? "Positive" : "Zero"],
          ]),
          B.notice(
            "info",
            "A local parser, not eval.",
            "The page tokenises the expression and walks a small grammar. It accepts one expression, up to 500 characters and 64 levels of nesting, and it never sends the text anywhere.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the expression.",
            cause instanceof Error ? cause.message : "The expression could not be evaluated.",
          ),
        ],
      }
    }
  },
})
