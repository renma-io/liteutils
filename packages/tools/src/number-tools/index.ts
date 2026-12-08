import { B, defineCompute, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { chequeWords, NumberInputError, numberToWords, type CurrencyKey } from "./numbers.ts"

type NumberValues = ValuesOf<typeof meta.fields>

const wordsResult = (values: NumberValues): Result => {
  const text =
    values.style === "cheque"
      ? chequeWords(values.value, values.currency as CurrencyKey)
      : numberToWords(values.value)
  const words = text.split(/\s+/u).filter((part) => part.length > 0).length
  return {
    primaryText: text,
    blocks: [
      B.text(text, { fileName: "number-words.txt" }),
      B.stats([
        ["Style", values.style === "cheque" ? "Cheque" : "Standard"],
        ["Words", String(words)],
        ["Characters", String(Array.from(text).length)],
        ...(values.style === "cheque" ? [["Currency", values.currency] as const] : []),
      ]),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      return wordsResult(values)
    } catch (cause) {
      if (cause instanceof NumberInputError) {
        return {
          blocks: [B.notice("error", "Could not convert this number", cause.message)],
        }
      }
      throw cause
    }
  },
})
