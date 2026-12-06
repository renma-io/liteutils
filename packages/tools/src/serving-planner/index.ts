import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Copied from the frozen legacy kitchen implementation so amounts keep the same text. */
const trim = (value: number, digits = 2): string =>
  Number.isInteger(value) ? String(value) : String(round(value, digits)).replace(/\.?0+$/u, "")

export default defineCompute(meta, {
  compute: (values) => {
    const guests = Math.max(1, values.guests)
    const sides = Math.max(0, values.sides)
    const buffer = values.buffer / 100
    const people = Math.ceil(guests * (1 + buffer))
    const grams = (perPerson: number): string => trim((people * perPerson) / 1000, 2)

    return {
      primaryText: `Plan for ${people} servings (${trim(guests, 0)} guests + ${trim(buffer * 100, 0)}% buffer)`,
      blocks: [
        B.metric("Servings", trim(people, 0), {
          caption: `${trim(guests, 0)} guests + ${trim(buffer * 100, 0)}% buffer`,
        }),
        B.table(
          ["Item", "Amount"],
          [
            ["Protein", `${grams(180)} kg`],
            ["Starch", `${grams(150)} kg`],
            ["Vegetables", `${grams(200)} kg`],
            ...Array.from(
              { length: sides },
              (_, index) => [`Side ${index + 1}`, `${grams(150)} kg`] as const,
            ),
            ["Sauce", `${trim(people * 60, 0)} ml`],
            ["Bread", `${grams(60)} kg`],
          ],
        ),
        B.notice(
          "info",
          "A shopping estimate, not a menu.",
          "Adjust for appetite, dietary needs and leftovers. The buffer applies to every ingredient, including sauce and bread.",
        ),
      ],
    }
  },
})
