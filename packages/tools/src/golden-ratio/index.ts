import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { PHI, goldenSides, type GoldenSides } from "./ratio.ts"

const DIAGRAM = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 198" role="img">',
  '<rect x="0.5" y="0.5" width="319" height="197" fill="#f8fafc" stroke="#475569"/>',
  '<rect x="0.5" y="0.5" width="197" height="197" fill="#e0e7ff" stroke="#4338ca"/>',
  '<rect x="198" y="0.5" width="121.5" height="197" fill="#c7d2fe" stroke="#4338ca"/>',
  '<line x1="0" y1="198" x2="320" y2="198" stroke="#475569"/>',
  "</svg>",
].join("")

const labelFor = (mode: string): string =>
  mode === "width" ? "Short side" : mode === "height" ? "Long side" : "Long part"

export default defineCompute(meta, {
  compute: (values) => {
    let sides: GoldenSides
    try {
      sides = goldenSides(values.value, values.mode)
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "That measurement cannot make a golden rectangle.",
            cause instanceof Error ? cause.message : "Enter a positive number.",
          ),
        ],
      }
    }
    const primary =
      values.mode === "width" ? sides.short : values.mode === "height" ? sides.long : sides.long
    const summary = [
      `Long side: ${fmt.number(sides.long, 2)}`,
      `Short side: ${fmt.number(sides.short, 2)}`,
      `Total: ${fmt.number(sides.total, 2)}`,
      `Ratio: ${fmt.number(PHI, 6)}`,
    ].join("\n")
    return {
      primaryText: summary,
      blocks: [
        B.metric(labelFor(values.mode), fmt.number(primary, 2), {
          caption: `φ ${fmt.number(PHI, 6)} · ${values.mode === "split" ? "split of the total" : "from the known side"}`,
        }),
        B.stats([
          ["Long side", fmt.number(sides.long, 2)],
          ["Short side", fmt.number(sides.short, 2)],
          ["Total", fmt.number(sides.total, 2)],
          ["Ratio", fmt.number(PHI, 6)],
        ]),
        B.table(
          ["Measure", "Value"],
          [
            ["Long side", fmt.number(sides.long, 2)],
            ["Short side", fmt.number(sides.short, 2)],
            ["Total", fmt.number(sides.total, 2)],
          ],
          { title: "Golden rectangle", csvName: "golden-ratio.csv" },
        ),
        B.svg(DIAGRAM, "A golden rectangle divided into a square and a smaller golden rectangle", {
          fileName: "golden-ratio.svg",
        }),
        B.notice(
          "info",
          "A proportion, not a rule.",
          "The golden ratio is a useful starting point for layout. Rounding to whole pixels will always bend the ratio slightly.",
        ),
      ],
    }
  },
})
