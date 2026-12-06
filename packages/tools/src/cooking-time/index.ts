import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Copied from the frozen legacy kitchen implementation so times keep the same text. */
const trim = (value: number, digits = 2): string =>
  Number.isInteger(value) ? String(value) : String(round(value, digits)).replace(/\.?0+$/u, "")

interface CookingRule {
  readonly label: string
  readonly low: number
  readonly high: number
  readonly safe: number
}

const COOKING: Readonly<Record<string, CookingRule>> = {
  chicken: { label: "Chicken", low: 50, high: 60, safe: 74 },
  beef: { label: "Beef roast", low: 25, high: 30, safe: 63 },
  lamb: { label: "Lamb", low: 30, high: 35, safe: 63 },
  pork: { label: "Pork", low: 35, high: 40, safe: 63 },
  turkey: { label: "Turkey", low: 40, high: 45, safe: 74 },
  salmon: { label: "Salmon", low: 18, high: 22, safe: 63 },
}

export default defineCompute(meta, {
  compute: (values) => {
    const preset = COOKING[values.food] ?? COOKING["chicken"]
    if (preset === undefined) {
      return {
        blocks: [B.notice("error", "Choose a food.", "Pick a food to estimate its cooking time.")],
      }
    }
    const weight = Math.max(0.1, values.weight)
    const temperature = values.temperature
    const low = trim(weight * preset.low, 0)
    const high = trim(weight * preset.high, 0)
    const range = `${low}–${high} min`

    return {
      primaryText: `${preset.label} ${trim(weight, 2)} kg at ${trim(temperature, 0)} °C: ${range}`,
      blocks: [
        B.metric("Cook time", range, {
          caption: `${preset.label} · ${trim(weight, 2)} kg at ${trim(temperature, 0)} °C`,
        }),
        B.stats([
          ["Food", preset.label],
          ["Weight", `${trim(weight, 2)} kg`],
          ["Oven", `${trim(temperature, 0)} °C`],
          ["Safe internal temperature", `${preset.safe} °C`],
        ]),
        B.notice(
          "warn",
          "Use a thermometer.",
          "Times are guidance, not a food-safety guarantee. Check the thickest part reaches the safe internal temperature.",
        ),
      ],
    }
  },
})
