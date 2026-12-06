import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Copied from the frozen legacy kitchen implementation so amounts keep the same text. */
const trim = (value: number, digits = 2): string =>
  Number.isInteger(value) ? String(value) : String(round(value, digits)).replace(/\.?0+$/u, "")

const DENSITY: Readonly<Record<string, number>> = {
  flour: 0.53,
  sugar: 0.85,
  butter: 0.96,
  rice: 0.85,
  cocoa: 0.42,
  water: 1,
}

export default defineCompute(meta, {
  compute: (values) => {
    const amount = Math.max(0, values.amount)
    const { ingredient, unit } = values
    const millilitres =
      unit === "cups"
        ? amount * 240
        : unit === "tbsp"
          ? amount * 15
          : unit === "tsp"
            ? amount * 5
            : amount
    const density = DENSITY[ingredient] ?? 0.53
    const grams = millilitres * density
    const cups = millilitres / 240
    const tablespoons = millilitres / 15
    const gramsText = `${trim(grams, 1)} g`

    return {
      primaryText: `${trim(amount)} ${unit} ${ingredient} ≈ ${gramsText}`,
      blocks: [
        B.metric("Weight", gramsText, {
          caption: `${trim(amount)} ${unit} ${ingredient} at ${trim(density, 2)} g/ml`,
        }),
        B.table(
          ["Measure", "Amount"],
          [
            ["Cups", trim(cups, 2)],
            ["Tablespoons", trim(tablespoons, 2)],
            ["Millilitres", trim(millilitres, 1)],
          ],
        ),
        B.notice(
          "info",
          "Density depends on grind and packing.",
          "Weigh once with your own scoop, then keep your own note for that ingredient and brand.",
        ),
      ],
    }
  },
})
