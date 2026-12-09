import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const ACTIVITY_FACTORS: ReadonlyArray<{
  readonly value: string
  readonly label: string
  readonly factor: number
}> = [
  { value: "sedentary", label: "Sedentary", factor: 1.2 },
  { value: "light", label: "Lightly active", factor: 1.375 },
  { value: "moderate", label: "Moderately active", factor: 1.55 },
  { value: "active", label: "Very active", factor: 1.725 },
  { value: "extra", label: "Extra active", factor: 1.9 },
]

const KG_PER_LB = 0.45359237
const CM_PER_IN = 2.54

const kcal = (value: number): string => `${fmt.number(Math.round(value), 0)} kcal`

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const weightKg = values.units === "metric" ? values.weightKg : values.weightLb * KG_PER_LB
      const heightCm = values.units === "metric" ? values.heightCm : values.heightIn * CM_PER_IN
      for (const [label, value] of [
        ["Weight", weightKg],
        ["Height", heightCm],
        ["Age", values.age],
      ] as const) {
        if (!Number.isFinite(value) || value <= 0)
          throw new Error(`${label} must be greater than zero.`)
      }
      if (values.age < 13 || values.age > 120) {
        throw new Error("Use an age between 13 and 120 years.")
      }
      const activity = ACTIVITY_FACTORS.find((row) => row.value === values.activity)
      if (activity === undefined) throw new Error("Choose one of the listed activity levels.")
      const sexAdjustment = values.sex === "male" ? 5 : -161
      const bmr = 10 * weightKg + 6.25 * heightCm - 5 * values.age + sexAdjustment
      if (!Number.isFinite(bmr) || bmr <= 0)
        throw new Error("Those measurements do not give a usable BMR.")
      const tdee = bmr * activity.factor
      if (!Number.isFinite(tdee)) throw new Error("The daily total is too large to calculate.")
      return {
        primaryText: kcal(tdee),
        blocks: [
          B.metric("Daily calories", kcal(tdee), {
            caption: `${activity.label} · maintain`,
          }),
          B.stats([
            ["BMR at rest", kcal(bmr)],
            ["Activity factor", `${fmt.number(activity.factor, 3)}×`],
            ["Mild loss", kcal(tdee - 250)],
            ["Mild gain", kcal(tdee + 250)],
            [
              "Units used",
              values.units === "metric"
                ? `${fmt.number(values.weightKg, 1)} kg · ${fmt.number(values.heightCm, 1)} cm`
                : `${fmt.number(values.weightLb, 1)} lb · ${fmt.number(values.heightIn, 1)} in`,
            ],
          ]),
          B.table(
            [
              { label: "Activity" },
              { label: "Factor", align: "end" },
              { label: "Daily calories", align: "end" },
            ],
            ACTIVITY_FACTORS.map((row) => [
              row.label,
              `${fmt.number(row.factor, 3)}×`,
              kcal(bmr * row.factor),
            ]),
            { title: "The same body at five activity levels", csvName: "activity-calories.csv" },
          ),
          B.notice(
            "info",
            "An estimate, not a prescription.",
            "The Mifflin-St Jeor equation estimates typical adults. Treat the result as a starting point and adjust gradually using your own weight trend and how you feel.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the measurements.",
            cause instanceof Error
              ? cause.message
              : "The calorie estimate could not be calculated.",
          ),
        ],
      }
    }
  },
})
