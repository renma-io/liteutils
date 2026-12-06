import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Copied from the frozen legacy kitchen implementation so quantities keep the same text. */
const trim = (value: number, digits = 2): string =>
  Number.isInteger(value) ? String(value) : String(round(value, digits)).replace(/\.?0+$/u, "")

export default defineCompute(meta, {
  compute: (values) => {
    const water = Math.max(0, values.water)
    const food = Math.max(0, values.food)
    const percent = values.salt

    if (values.mode === "dry") {
      if (food === 0) {
        return {
          blocks: [
            B.notice(
              "error",
              "Add the food weight.",
              "A dry brine needs the food weight to calculate the salt.",
            ),
          ],
        }
      }
      const salt = food * (percent / 100)
      const saltText = `${trim(salt, 1)} g`
      return {
        primaryText: `${saltText} salt · ${trim(percent, 1)}% dry brine`,
        blocks: [
          B.metric("Salt", saltText, {
            caption: `${trim(percent, 1)}% salt by food weight · ${trim(food, 1)} g food`,
          }),
          B.stats([
            ["Food", `${trim(food, 1)} g`],
            ["Salt percentage", `${trim(percent, 1)}%`],
            ["Brine type", "Dry"],
          ]),
          B.notice(
            "info",
            "Weigh the salt.",
            "A dry brine is measured against the food weight. Spread it evenly and refrigerate uncovered.",
          ),
        ],
      }
    }

    const salt = water * 1000 * (percent / 100)
    const saltText = `${trim(salt, 1)} g`
    return {
      primaryText: `${saltText} salt · ${trim(percent, 1)}% wet brine`,
      blocks: [
        B.metric("Salt", saltText, {
          caption: `${trim(percent, 1)}% salt by water weight · ${trim(water, 2)} L water`,
        }),
        B.stats([
          ["Water", `${trim(water, 2)} L`],
          ["Salt percentage", `${trim(percent, 1)}%`],
          ...(food > 0 ? [["Food", `${trim(food, 1)} g`] as const] : []),
        ]),
        B.notice(
          "info",
          "Stir until dissolved.",
          "Keep the food submerged and refrigerated. A wet brine is measured against the water weight.",
        ),
      ],
    }
  },
})
