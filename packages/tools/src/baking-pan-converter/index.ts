import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const trim = (value: number, digits = 2): string =>
  Number.isInteger(value) ? String(value) : String(round(value, digits)).replace(/\.?0+$/, "")

export default defineCompute(meta, {
  compute: (values) => {
    const roundPan = values.shape === "round"
    const size = values.diameter
    const depth = Math.max(0.1, values.depth)
    const area = roundPan ? Math.PI * (size / 2) ** 2 : size ** 2
    const volume = area * depth
    const equivalentSquare = Math.sqrt(area)
    const equivalentRound = Math.sqrt(area / Math.PI) * 2
    const label = roundPan ? "Round" : "Square"
    const measure = roundPan ? "across" : "side"
    const text = [
      `${label} pan: ${trim(size)} cm ${measure} · ${trim(depth)} cm deep`,
      `Area: ${trim(area, 1)} cm² · volume: ${trim(volume / 1000, 2)} L`,
      "",
      `Equivalent square side: ${trim(equivalentSquare, 1)} cm`,
      `Equivalent round diameter: ${trim(equivalentRound, 1)} cm`,
      "",
      "Matched by area at the same depth. If the depth changes, match the volume instead.",
    ].join("\n")

    return {
      primaryText: text,
      blocks: [
        B.metric("Area", `${trim(area, 1)} cm²`, {
          caption: `${label} pan ${trim(size)} cm ${measure} · ${trim(depth)} cm deep · ${trim(volume / 1000, 2)} L`,
        }),
        B.stats([
          ["Volume", `${trim(volume / 1000, 2)} L`],
          ["Equivalent square", `${trim(equivalentSquare, 1)} cm side`],
          ["Equivalent round", `${trim(equivalentRound, 1)} cm diameter`],
        ]),
        B.notice(
          "info",
          "Matched by area at the same depth.",
          "If the depth changes, match the volume instead. Check the centre early when you change pan shape.",
        ),
      ],
    }
  },
})
