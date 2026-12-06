import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Copied from the frozen legacy kitchen implementation so amounts keep the same text. */
const trim = (value: number, digits = 2): string => {
  if (Number.isInteger(value)) return String(value)
  const rounded = round(value, digits)
  if (rounded === 0) return "0"
  return String(rounded).replace(/\.?0+$/u, "")
}

export default defineCompute(meta, {
  compute: (values) => {
    const flour = Math.max(1, values.flour)
    const hydration = values.hydration / 100
    const starter = Math.max(0, values.starter)
    const starterHydration = values.starterHydration / 100
    const saltPercent = values.salt / 100
    const starterFlour = starter / (1 + starterHydration)
    const starterWater = starter - starterFlour
    const totalFlour = flour + starterFlour
    const addedWater = flour * hydration
    const totalWater = addedWater + starterWater
    const actualHydration = totalWater / totalFlour
    const salt = totalFlour * saltPercent
    const hydrationText = `${trim(actualHydration * 100, 2)}%`

    return {
      primaryText: `Total hydration: ${hydrationText}`,
      blocks: [
        B.metric("Total hydration", hydrationText, {
          caption: `${trim(flour, 1)} g flour + ${trim(starter, 1)} g starter at ${trim(values.starterHydration, 1)}% hydration`,
        }),
        B.table(
          ["Component", "Amount"],
          [
            [
              "Flour",
              `${trim(totalFlour, 1)} g (${trim(flour, 1)} g + ${trim(starterFlour, 1)} g in starter)`,
            ],
            [
              "Water",
              `${trim(totalWater, 1)} g (${trim(addedWater, 1)} g added + ${trim(starterWater, 1)} g in starter)`,
            ],
            ["Starter", `${trim(starter, 1)} g`],
            ["Salt", `${trim(salt, 1)} g`],
            ["Dough weight", `${trim(totalFlour + totalWater + salt, 1)} g`],
          ],
        ),
        B.notice(
          "info",
          "The starter counts as both flour and water.",
          "Total hydration is higher than the target because the starter adds water. Salt is measured against the total flour.",
        ),
      ],
    }
  },
})
