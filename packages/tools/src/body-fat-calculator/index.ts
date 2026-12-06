import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const fixed = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : "—"

const decimal = (value: number, digits = 1): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)

const band = (percent: number, sex: "male" | "female"): string => {
  if (sex === "male") {
    if (percent < 6) return "Essential fat"
    if (percent < 14) return "Athletic"
    if (percent < 18) return "Fitness"
    if (percent < 25) return "Average"
    return "Obese"
  }
  if (percent < 14) return "Essential fat"
  if (percent < 21) return "Athletic"
  if (percent < 25) return "Fitness"
  if (percent < 32) return "Average"
  return "Obese"
}

const invalid = (message: string) => ({
  blocks: [B.notice("error", "Check the measurements.", message)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const { height, waist, neck, hip, weight } = values
    if (values.sex !== "male" && values.sex !== "female") {
      return invalid("Choose male or female for the Navy formula.")
    }
    if (!Number.isFinite(height) || height <= 0) {
      return invalid("Height must be greater than zero.")
    }
    if (!Number.isFinite(waist) || waist <= 0) {
      return invalid("Waist must be greater than zero.")
    }
    if (!Number.isFinite(neck) || neck <= 0) {
      return invalid("Neck must be greater than zero.")
    }
    if (!Number.isFinite(weight) || weight <= 0) {
      return invalid("Weight must be greater than zero.")
    }

    let bodyFat: number
    if (values.sex === "male") {
      if (waist <= neck) {
        return invalid("Waist must be larger than neck for the male Navy formula.")
      }
      bodyFat =
        495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(height)) - 450
    } else {
      if (!Number.isFinite(hip) || hip <= 0) {
        return invalid("Hip must be greater than zero for the female Navy formula.")
      }
      if (waist + hip <= neck) {
        return invalid("Waist plus hip must be larger than neck for the female Navy formula.")
      }
      bodyFat =
        495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(height)) -
        450
    }
    if (!Number.isFinite(bodyFat) || bodyFat <= 0 || bodyFat >= 75) {
      return invalid(
        "These measurements fall outside the Navy formula's range. Re-check the tape values.",
      )
    }

    const fatMass = (weight * bodyFat) / 100
    const leanMass = weight - fatMass
    const percentText = `${fixed(bodyFat, 1)}%`
    const bandText = band(bodyFat, values.sex)

    return {
      primaryText: `Body fat: ${percentText}`,
      blocks: [
        B.metric("Body fat", percentText, {
          caption: `Navy tape method · ${bandText} band`,
        }),
        B.stats([
          ["Fat mass", `${decimal(fatMass, 1)} kg`],
          ["Lean mass", `${decimal(leanMass, 1)} kg`],
          ["Band", `${bandText} (ACE ranges; screening only)`],
        ]),
        B.notice(
          "info",
          "A field estimate, not a DEXA scan.",
          "Measurement technique and hydration change the result. Use the same method each time, and treat this as screening rather than medical advice.",
        ),
      ],
    }
  },
})
