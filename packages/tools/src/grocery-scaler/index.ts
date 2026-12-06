import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Copied from the frozen legacy kitchen implementation so quantities keep the same text. */
const trim = (value: number, digits = 2): string =>
  Number.isInteger(value) ? String(value) : String(round(value, digits)).replace(/\.?0+$/u, "")

const scaleLine = (line: string, factor: number): string =>
  line.replace(/(-?\d+(?:[.,]\d+)?)/g, (match) => {
    const value = Number.parseFloat(match.replace(",", "."))
    if (!Number.isFinite(value)) return match
    return trim(value * factor)
  })

const scaledList = (text: string, factor: number): string =>
  text
    .split(/\r?\n/)
    .map((line) => (line.trim().length === 0 ? line : scaleLine(line, factor)))
    .join("\n")

const countLines = (text: string): number =>
  text.length === 0 ? 0 : text.replace(/\r\n?/g, "\n").split("\n").length

export default defineCompute(meta, {
  compute: (values) => {
    const factor = Math.max(0.01, values.factor)
    if (values.text.trim().length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Add the shopping list.",
            "Enter one item per line, with quantities such as 500g mince.",
          ),
        ],
      }
    }

    const output = scaledList(values.text, factor)

    return {
      primaryText: output,
      blocks: [
        B.metric("Scaled", `×${trim(factor, 2)}`, {
          caption: `${countLines(values.text)} list lines`,
        }),
        B.code("text", output, { fileName: "scaled-shopping-list.txt" }),
        B.stats([
          ["Scale factor", `×${trim(factor, 2)}`],
          ["List lines", String(countLines(values.text))],
        ]),
        B.notice(
          "info",
          "Round up to the pack size you can actually buy.",
          "Quantities are multiplied in place; units and packaging notes stay as written.",
        ),
      ],
    }
  },
})
