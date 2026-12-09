import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const LIMIT = 1_000_000_000_000_000

const display = (value: number): string => fmt.number(Object.is(value, -0) ? 0 : value, 10)

export default defineCompute(meta, {
  compute: (values) => {
    try {
      for (const [label, value] of [
        ["Dividend", values.dividend],
        ["Divisor", values.divisor],
      ] as const) {
        if (!Number.isFinite(value)) throw new Error(`${label} must be a finite number.`)
        if (Math.abs(value) > LIMIT) throw new Error(`${label} is outside the supported range.`)
      }
      if (values.divisor === 0) throw new Error("The divisor cannot be zero.")
      const truncatedRemainder = values.dividend % values.divisor
      const truncatedQuotient = Math.trunc(values.dividend / values.divisor)
      const flooredRemainder = (truncatedRemainder + values.divisor) % values.divisor
      const flooredQuotient = Math.floor(values.dividend / values.divisor)
      if (
        ![truncatedRemainder, truncatedQuotient, flooredRemainder, flooredQuotient].every(
          Number.isFinite,
        )
      ) {
        throw new Error("That division is too large to calculate.")
      }
      const floored = values.convention === "floored"
      const quotient = floored ? flooredQuotient : truncatedQuotient
      const remainder = floored ? flooredRemainder : truncatedRemainder
      return {
        primaryText: display(remainder),
        blocks: [
          B.metric(floored ? "Modulo" : "Remainder", display(remainder), {
            caption: `${display(values.dividend)} mod ${display(values.divisor)} · ${floored ? "floored" : "truncated"}`,
          }),
          B.stats([
            ["Dividend", display(values.dividend)],
            ["Divisor", display(values.divisor)],
            ["Quotient", display(quotient)],
            ["Remainder", display(remainder)],
            [
              "Identity",
              `${display(values.dividend)} = ${display(values.divisor)} × ${display(quotient)} + ${display(remainder)}`,
            ],
          ]),
          B.table(
            [
              { label: "Convention" },
              { label: "Quotient", align: "end" },
              { label: "Remainder", align: "end" },
            ],
            [
              ["Truncated", display(truncatedQuotient), display(truncatedRemainder)],
              ["Floored", display(flooredQuotient), display(flooredRemainder)],
            ],
            { title: "Both remainder conventions", csvName: "modulo.csv" },
          ),
          B.notice(
            "info",
            "The sign convention is a choice.",
            "Truncated division keeps the sign of the dividend, which is what JavaScript's % operator does. Floored division keeps the sign of the divisor, which is the usual mathematical modulo.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the division.",
            cause instanceof Error ? cause.message : "The remainder could not be calculated.",
          ),
        ],
      }
    }
  },
})
