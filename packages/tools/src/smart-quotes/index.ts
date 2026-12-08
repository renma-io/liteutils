import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const SINGLE_QUOTES = /[\u2018\u2019\u201A\u201B\u2032]/gu
const DOUBLE_QUOTES = /[\u201C\u201D\u201E\u201F\u2033]/gu
const DASHES = /[\u2012\u2013\u2014\u2015\u2212]/gu
const ELLIPSIS = /\u2026/gu

const replaceCounted = (
  text: string,
  pattern: RegExp,
  replacement: string,
): { readonly text: string; readonly count: number } => {
  let count = 0
  const output = text.replace(pattern, () => {
    count += 1
    return replacement
  })
  return { text: output, count }
}

export default defineCompute(meta, {
  compute: (values) => {
    const single = replaceCounted(values.text, SINGLE_QUOTES, "'")
    const double = replaceCounted(single.text, DOUBLE_QUOTES, '"')
    const dashes = values.dashes
      ? replaceCounted(double.text, DASHES, "-")
      : { text: double.text, count: 0 }
    const ellipsis = values.ellipsis
      ? replaceCounted(dashes.text, ELLIPSIS, "...")
      : { text: dashes.text, count: 0 }
    const quotes = single.count + double.count
    const total = quotes + dashes.count + ellipsis.count
    return {
      primaryText: ellipsis.text,
      blocks: [
        B.code("text", ellipsis.text),
        B.stats([
          ["Quotes replaced", String(quotes)],
          ["Dashes replaced", String(dashes.count)],
          ["Ellipses replaced", String(ellipsis.count)],
          ["Characters changed", String(total)],
        ]),
      ],
    }
  },
})
