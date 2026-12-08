import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { snapToGrid, type GridSnap } from "./grid.ts"

const signed = (value: number): string =>
  value === 0 ? "0 px" : `${value > 0 ? "+" : ""}${fmt.number(value, 0)} px`

const tableRows = (snap: GridSnap, grid: number) => {
  const first = Math.max(0, snap.units - 3)
  return Array.from({ length: 7 }, (_, index) => {
    const units = first + index
    return [String(units), `${fmt.number(units * grid, 0)} px`, signed(units * grid - snap.pixels)]
  })
}

export default defineCompute(meta, {
  compute: (values) => {
    let snap: GridSnap
    try {
      snap = snapToGrid(values.size, values.grid, values.rounding)
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Those grid values cannot be used.",
            cause instanceof Error ? cause.message : "Enter a size and a positive grid step.",
          ),
        ],
      }
    }
    const adjustment = snap.difference
    return {
      primaryText: [
        `${fmt.number(snap.pixels, 0)} px · ${snap.units} × ${fmt.number(values.grid, 0)} px grid`,
        `Adjustment: ${signed(adjustment)}`,
        `Remainder: ${fmt.number(snap.remainder, 0)} px`,
      ].join("\n"),
      blocks: [
        B.metric("Snapped size", `${fmt.number(snap.pixels, 0)} px`, {
          caption: `${snap.units} × ${fmt.number(values.grid, 0)} px grid`,
          tone: adjustment === 0 ? "good" : "neutral",
        }),
        B.stats([
          ["Grid", `${fmt.number(values.grid, 0)} px`],
          ["Exact grid units", fmt.number(snap.rawUnits, 3)],
          ["Adjustment", signed(adjustment)],
          ["Remainder", `${fmt.number(snap.remainder, 0)} px`],
        ]),
        B.table(["Grid units", "Size", "From the answer"], tableRows(snap, values.grid), {
          title: "Nearby grid steps",
          csvName: "grid-steps.csv",
        }),
        B.notice(
          "info",
          "A design check, not an edit.",
          "Nothing is resized. Copy the snapped value into the layout, spacing token or CSS rule that needs it.",
        ),
      ],
    }
  },
})
