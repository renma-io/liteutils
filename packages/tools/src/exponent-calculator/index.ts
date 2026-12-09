import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const display = (raw: number, digits = 8): string => {
  const value = Object.is(raw, -0) ? 0 : raw
  if (!Number.isFinite(value)) return String(value)
  if (value !== 0 && (Math.abs(value) >= 1e15 || Math.abs(value) < 1e-9)) {
    return value
      .toExponential(6)
      .replace(/\.?0+e/u, "e")
      .replace("e+", "e")
  }
  return fmt.number(value, digits)
}

const power = (base: number, exponent: number): number => {
  if (!Number.isFinite(base) || !Number.isFinite(exponent)) {
    throw new Error("The base and exponent must be finite numbers.")
  }
  if (base === 0 && exponent === 0) throw new Error("0 to the power 0 is undefined.")
  if (base === 0 && exponent < 0) throw new Error("Zero cannot be raised to a negative power.")
  if (base < 0 && !Number.isInteger(exponent)) {
    throw new Error("A negative base needs a whole-number exponent.")
  }
  const result = base ** exponent
  if (!Number.isFinite(result)) throw new Error("That power is too large to show.")
  return result
}

const root = (radicand: number, degree: number): number => {
  if (!Number.isFinite(radicand) || !Number.isFinite(degree)) {
    throw new Error("The radicand and root degree must be finite numbers.")
  }
  if (!Number.isInteger(degree) || degree < 2 || degree > 100) {
    throw new Error("The root degree must be a whole number from 2 to 100.")
  }
  if (radicand < 0 && degree % 2 === 0) {
    throw new Error("An even root of a negative number is not a real number.")
  }
  const magnitude = Math.abs(radicand) ** (1 / degree)
  return radicand < 0 ? -magnitude : magnitude
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      if (values.operation === "root") {
        const result = root(values.radicand, values.degree)
        return {
          primaryText: display(result),
          blocks: [
            B.metric("Root", display(result), {
              caption: `${values.degree}${values.degree === 2 ? "nd" : values.degree === 3 ? "rd" : "th"} root of ${display(values.radicand)}`,
            }),
            B.stats([
              ["Radicand", display(values.radicand)],
              ["Degree", fmt.number(values.degree, 0)],
              ["Squared", display(result * result)],
              ["Reciprocal", result === 0 ? "Not defined" : display(1 / result)],
              ["Sign", result < 0 ? "Negative" : result > 0 ? "Positive" : "Zero"],
            ]),
            B.table(
              [{ label: "Degree" }, { label: "Root", align: "end" }],
              [2, 3, 4, 5, 6].map((degree) => {
                const valid = values.radicand >= 0 || degree % 2 === 1
                return [
                  `${degree}${degree === 2 ? "nd" : degree === 3 ? "rd" : "th"}`,
                  valid ? display(root(values.radicand, degree)) : "Not real",
                ]
              }),
              { title: "Roots of the same radicand", csvName: "roots.csv" },
            ),
          ],
        }
      }

      const result = power(values.base, values.exponent)
      return {
        primaryText: display(result),
        blocks: [
          B.metric("Power", display(result), {
            caption: `${display(values.base)} ^ ${display(values.exponent)}`,
          }),
          B.stats([
            ["Base", display(values.base)],
            ["Exponent", display(values.exponent)],
            ["Scientific", result === 0 ? "0" : result.toExponential(6)],
            ["Reciprocal", result === 0 ? "Not defined" : display(1 / result)],
            ["Sign", result < 0 ? "Negative" : result > 0 ? "Positive" : "Zero"],
          ]),
          B.table(
            [
              { label: "Exponent", align: "end" },
              { label: "Power", align: "end" },
            ],
            [1, 2, 3, 4, 5, 6].map((exponent) => {
              let text: string
              try {
                text = display(power(values.base, exponent))
              } catch {
                text = "Too large"
              }
              return [fmt.number(exponent, 0), text]
            }),
            { title: "Whole-number powers of the base", csvName: "powers.csv" },
          ),
          B.notice(
            "info",
            "Real-number results only.",
            "Fractional exponents become roots, and even roots of negative numbers are not real. The calculator reports that boundary instead of returning NaN.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the power or root.",
            cause instanceof Error ? cause.message : "The power could not be calculated.",
          ),
        ],
      }
    }
  },
})
