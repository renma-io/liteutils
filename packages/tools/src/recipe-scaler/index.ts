import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Copied from the frozen legacy kitchen implementation so quantities keep the same text. */
const trim = (value: number, digits = 2): string =>
  Number.isInteger(value) ? String(value) : String(round(value, digits)).replace(/\.?0+$/, "")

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
    const from = Math.max(0.01, values.fromServings)
    const to = Math.max(0.01, values.toServings)
    const factor = to / from
    if (values.text.trim().length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Add one ingredient per line.",
            "Each line can hold a quantity and a unit, such as 200g flour.",
          ),
        ],
      }
    }

    const output = scaledList(values.text, factor)

    return {
      primaryText: output,
      blocks: [
        B.metric("Scaled", `${trim(from)} → ${trim(to)} servings`, {
          caption: `×${trim(factor, 3)} · ${countLines(values.text)} ingredient lines`,
        }),
        B.code("text", output, { fileName: "scaled-recipe.txt" }),
        B.stats([
          ["Scale factor", `×${trim(factor, 3)}`],
          ["Ingredient lines", String(countLines(values.text))],
        ]),
      ],
    }
  },
})
