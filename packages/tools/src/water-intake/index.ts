import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const fixed = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : "—"

const whole = (value: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(value))

const invalid = (title: string, body: string) => ({
  blocks: [B.notice("error", title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const weight = values.weight
    if (!Number.isFinite(weight) || weight <= 0) {
      return invalid("Check the weight.", "Weight must be greater than zero.")
    }

    const exercise = Number.isFinite(values.exercise) ? Math.max(0, values.exercise) : 0
    const climate =
      values.climate === "hot" ? "hot" : values.climate === "cold" ? "cold" : "temperate"
    const climateLabel =
      climate === "hot" ? "Hot or humid" : climate === "cold" ? "Cold" : "Temperate"
    const climateFactor = climate === "hot" ? 1.1 : 1
    const base = weight * 0.035
    const exerciseLitres = (exercise / 60) * 0.35
    const litres = (base + exerciseLitres) * climateFactor
    const litresText = `${fixed(litres, 1)} L/day`

    return {
      primaryText: `Water goal: ${litresText}`,
      blocks: [
        B.metric("Water goal", litresText, {
          caption: `${climateLabel} · ${whole(exercise)} min/day exercise`,
        }),
        B.stats([
          ["Base", `${fixed(base, 2)} L`, { caption: "35 ml per kg" }],
          ["Exercise", `${fixed(exerciseLitres, 2)} L`, { caption: "350 ml per hour" }],
          ["Climate", climateLabel, { caption: `×${fixed(climateFactor, 2)}` }],
          ["Cups (240 ml)", fixed(litres / 0.24, 1)],
          ["US fluid ounces", fixed(litres / 0.0295735295625, 1)],
          ["Millilitres", `${whole(litres * 1000)} ml`],
        ]),
        B.notice(
          "info",
          "A fluid estimate only.",
          "Food, health, medication and weather change real needs. Not medical advice.",
        ),
      ],
    }
  },
})
