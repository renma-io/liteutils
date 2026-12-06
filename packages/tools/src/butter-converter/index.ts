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
    const amount = Math.max(0, values.amount)
    const grams =
      values.unit === "sticks"
        ? amount * 113
        : values.unit === "cups"
          ? amount * 227
          : values.unit === "tbsp"
            ? amount * 14.2
            : amount
    const gramsText = `${trim(grams, 1)} g`
    const sticks = grams / 113
    const cups = grams / 227
    const tablespoons = grams / 14.2

    return {
      primaryText: `${gramsText} butter`,
      blocks: [
        B.metric("Butter", gramsText, {
          caption: `${trim(sticks, 2)} US sticks · ${trim(cups, 2)} cups · ${trim(tablespoons, 1)} tbsp`,
        }),
        B.stats([
          ["US sticks", trim(sticks, 2)],
          ["Cups", trim(cups, 2)],
          ["Grams", gramsText],
          ["Tablespoons", trim(tablespoons, 1)],
        ]),
        B.notice(
          "info",
          "US butter: 1 stick = 113 g = 8 tbsp.",
          "Australian sticks are heavier, usually 250 g. Check the wrapper before using a stick count from another country.",
        ),
      ],
    }
  },
})
