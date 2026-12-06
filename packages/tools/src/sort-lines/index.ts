import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const splitLines = (text: string): ReadonlyArray<string> =>
  text.length === 0 ? [] : text.split(/\r?\n/)

const firstNumber = (line: string): number => {
  const match = line.match(/[-+]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)/u)
  if (match === null) return Number.POSITIVE_INFINITY
  const value = Number.parseFloat(match[0].replaceAll(",", ""))
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY
}

const graphemes = (value: string): ReadonlyArray<string> => {
  if (typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" })
    return Array.from(segmenter.segment(value), (part) => part.segment)
  }
  return Array.from(value)
}

/** Sort logic copied from the frozen legacy `sort-lines` implementation. */
export default defineCompute(meta, {
  compute: (values) => {
    const collator = new Intl.Collator("en", {
      numeric: values.order === "natural",
      sensitivity: values.ignoreCase ? "base" : "variant",
    })
    const lines = splitLines(values.text)
    const sorted = lines
      .map((line, index) => ({ line, index }))
      .sort((left, right) => {
        let comparison: number
        switch (values.order) {
          case "natural":
            comparison = collator.compare(left.line, right.line)
            break
          case "length":
            comparison =
              graphemes(left.line).length - graphemes(right.line).length ||
              collator.compare(left.line, right.line)
            break
          case "numeric":
            comparison = firstNumber(left.line) - firstNumber(right.line)
            if (comparison === 0) comparison = collator.compare(left.line, right.line)
            break
          default:
            comparison = collator.compare(left.line, right.line)
        }
        if (comparison === 0) comparison = left.index - right.index
        return values.direction === "desc" ? -comparison : comparison
      })
      .map((entry) => entry.line)
    const output = sorted.join("\n")
    const longest = sorted.reduce((length, line) => Math.max(length, graphemes(line).length), 0)
    return {
      primaryText: output,
      blocks: [
        B.code("text", output),
        B.stats([
          ["Lines", String(sorted.length)],
          ["Longest line", String(longest)],
        ]),
      ],
    }
  },
})
