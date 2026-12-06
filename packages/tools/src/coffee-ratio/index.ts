import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Copied from the frozen legacy kitchen implementation so quantities keep the same text. */
const trim = (value: number, digits = 2): string =>
  Number.isInteger(value) ? String(value) : String(round(value, digits)).replace(/\.?0+$/u, "")

const ratioOf = (text: string): number => {
  const parts = text
    .split(":")
    .map((part) => Number.parseFloat(part.trim()))
    .filter((part) => Number.isFinite(part) && part > 0)
  return parts.length === 2 ? (parts[1] ?? 16) / (parts[0] ?? 1) : 16
}

export default defineCompute(meta, {
  compute: (values) => {
    const coffee = Math.max(0, values.coffee)
    const ratio = ratioOf(values.ratio)
    const water = values.water
    const waterGrams = water > 0 ? water : coffee * ratio
    const coffeeGrams = coffee > 0 ? coffee : waterGrams / ratio

    return {
      primaryText: `${trim(coffeeGrams, 1)} g coffee + ${trim(waterGrams)} g water`,
      blocks: [
        B.metric("Water", `${trim(waterGrams)} g`, {
          caption: `${trim(coffeeGrams, 1)} g coffee at 1:${trim(ratio)}`,
        }),
        B.stats([
          ["Coffee", `${trim(coffeeGrams, 1)} g`],
          ["Water", `${trim(waterGrams)} g`],
          ["Brew ratio", `1:${trim(ratio)}`],
          ["Water volume", `≈ ${trim(waterGrams, 0)} ml`],
        ]),
        B.notice(
          "info",
          "Start at 1:16 for pour-over.",
          "Adjust finer for a shorter ratio and coarser for a longer one. Water grams are treated as millilitres.",
        ),
      ],
    }
  },
})
