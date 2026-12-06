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
    const balls = Math.max(1, values.balls)
    const ballWeight = Math.max(50, values.ballWeight)
    const hydration = values.hydration / 100
    const salt = values.salt / 100
    const yeast = values.yeast / 100
    const dough = balls * ballWeight
    const flour = dough / (1 + hydration + salt + yeast)
    const flourText = `${trim(flour, 1)} g`

    return {
      primaryText: `${trim(balls, 0)} balls × ${trim(ballWeight, 0)} g = ${trim(dough, 0)} g dough`,
      blocks: [
        B.metric("Dough", `${trim(dough, 0)} g`, {
          caption: `${trim(balls, 0)} balls × ${trim(ballWeight, 0)} g each`,
        }),
        B.table(
          ["Ingredient", "Amount"],
          [
            ["Flour", flourText],
            ["Water", `${trim(flour * hydration, 1)} g`],
            ["Salt", `${trim(flour * salt, 1)} g`],
            ["Instant yeast", `${trim(flour * yeast, 1)} g`],
          ],
        ),
        B.notice(
          "info",
          "Mix, rest 30 minutes, then fold.",
          "Cold ferment for 24–48 hours for a better crust. Percentages are measured against the flour weight.",
        ),
      ],
    }
  },
})
