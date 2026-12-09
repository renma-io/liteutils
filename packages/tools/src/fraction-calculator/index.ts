import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  apply,
  decimalText,
  fractionText,
  mixedText,
  operationSymbol,
  parseRational,
} from "./fraction.ts"

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const left = parseRational(values.a)
      const right = parseRational(values.b)
      const result = apply(left, right, values.operation)
      const symbol = operationSymbol(values.operation)
      const leftText = fractionText(left)
      const rightText = fractionText(right)
      const resultText = fractionText(result)
      const decimal = decimalText(result)
      return {
        primaryText: resultText,
        blocks: [
          B.metric("Result", resultText, {
            caption: `${leftText} ${symbol} ${rightText}`,
          }),
          B.stats([
            ["Mixed number", mixedText(result)],
            ["Decimal preview", decimal],
            ["Numerator", result.num.toString()],
            ["Denominator", result.den.toString()],
            ["Exact", "Rational arithmetic"],
          ]),
          B.code(
            "text",
            [
              `${leftText} ${symbol} ${rightText} = ${resultText}`,
              `${leftText} = ${left.num}/${left.den}`,
              `${rightText} = ${right.num}/${right.den}`,
              `Result = ${resultText} (${decimal} as a decimal preview)`,
            ].join("\n"),
            { fileName: "fraction-work.txt" },
          ),
          B.table(
            [{ label: "Form" }, { label: "Value", align: "end" }],
            [
              ["Improper fraction", resultText],
              ["Mixed number", mixedText(result)],
              ["Decimal preview", decimal],
              [
                "Percent preview",
                `${decimalText({ num: result.num * 100n, den: result.den }, 6)}%`,
              ],
            ],
            { title: "One answer in four forms", csvName: "fraction-forms.csv" },
          ),
          B.notice(
            "info",
            "The fraction is exact; the decimal is a preview.",
            "Inputs are converted from their decimal spelling to exact integers, so the fraction is not limited by floating-point rounding. The decimal line is rounded to twelve places.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the fraction.",
            cause instanceof Error ? cause.message : "The fraction could not be calculated.",
          ),
        ],
      }
    }
  },
})
