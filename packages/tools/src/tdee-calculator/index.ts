import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const ACTIVITY_FACTORS: Readonly<Record<string, number>> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  "very-active": 1.9,
}

const ACTIVITY_LABELS: Readonly<Record<string, string>> = {
  sedentary: "Sedentary",
  light: "Light",
  moderate: "Moderate",
  active: "Active",
  "very-active": "Very active",
}

const fixed = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : "—"

const decimal = (value: number, digits = 1): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)

const whole = (value: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(value))

export default defineCompute(meta, {
  compute: (values) => {
    const { sex, age, height, weight } = values
    if (sex !== "male" && sex !== "female") {
      return {
        blocks: [B.notice("error", "Choose male or female for the Mifflin-St Jeor formula.")],
      }
    }
    if (!Number.isInteger(age) || age < 15 || age > 120) {
      return {
        blocks: [
          B.notice("error", "Check the age.", "Age must be a whole number between 15 and 120."),
        ],
      }
    }
    if (height < 100 || height > 250) {
      return {
        blocks: [B.notice("error", "Check the height.", "Height must be between 100 and 250 cm.")],
      }
    }
    if (weight < 30 || weight > 400) {
      return {
        blocks: [B.notice("error", "Check the weight.", "Weight must be between 30 and 400 kg.")],
      }
    }
    const factor = ACTIVITY_FACTORS[values.activity]
    const label = ACTIVITY_LABELS[values.activity]
    if (factor === undefined || label === undefined) {
      return { blocks: [B.notice("error", "Choose an activity level.")] }
    }

    const bmr = 10 * weight + 6.25 * height - 5 * age + (sex === "male" ? 5 : -161)
    const tdee = bmr * factor
    const tdeeText = `${whole(tdee)} kcal/day`

    return {
      primaryText: tdeeText,
      blocks: [
        B.metric("TDEE", tdeeText, {
          caption: `${label} activity ×${fixed(factor, 2)} · BMR ${whole(bmr)} kcal/day`,
        }),
        B.stats([
          ["BMR (Mifflin-St Jeor)", `${whole(bmr)} kcal/day`],
          ["Activity", `${label} ×${fixed(factor, 2)}`],
          [
            "Inputs",
            `${sex}, ${whole(age)} years, ${decimal(height, 1)} cm, ${decimal(weight, 1)} kg`,
          ],
        ]),
        B.notice(
          "info",
          "A planning estimate, not medical advice.",
          "Body composition, pregnancy, illness and training load can move real needs well away from this number.",
        ),
      ],
    }
  },
})
