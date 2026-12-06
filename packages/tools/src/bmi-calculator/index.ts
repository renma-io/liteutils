import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const fixed = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : "—"

const decimal = (value: number, digits = 1): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)

const bmiBand = (bmi: number): string => {
  if (bmi < 18.5) return "Underweight"
  if (bmi < 25) return "Healthy range"
  if (bmi < 30) return "Overweight"
  return "Obesity"
}

const toneFor = (bmi: number): "good" | "warn" | "bad" => {
  if (bmi < 18.5) return "warn"
  if (bmi < 25) return "good"
  if (bmi < 30) return "warn"
  return "bad"
}

export default defineCompute(meta, {
  compute: (values) => {
    const metric = values.units === "metric"
    const heightM = metric ? values.height / 100 : values.height * 0.0254
    const weightKg = metric ? values.weight : values.weight * 0.45359237
    if (heightM < 0.5 || heightM > 3) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the height.",
            "Enter a height between 50 cm and 3 m (20–118 in).",
          ),
        ],
      }
    }
    if (weightKg < 10 || weightKg > 500) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the weight.",
            "Enter a weight between 10 and 500 kg (22–1,102 lb).",
          ),
        ],
      }
    }

    const bmi = weightKg / heightM ** 2
    const lowKg = 18.5 * heightM ** 2
    const highKg = 24.9 * heightM ** 2
    const lowLb = lowKg / 0.45359237
    const highLb = highKg / 0.45359237
    const range = metric
      ? `${decimal(lowKg)}–${decimal(highKg)} kg (${decimal(lowLb)}–${decimal(highLb)} lb)`
      : `${decimal(lowLb)}–${decimal(highLb)} lb (${decimal(lowKg)}–${decimal(highKg)} kg)`
    const band = bmiBand(bmi)

    return {
      primaryText: fixed(bmi),
      blocks: [
        B.metric("BMI", fixed(bmi), {
          caption: `${band} · healthy BMI is 18.5–24.9`,
          tone: toneFor(bmi),
        }),
        B.stats([
          ["Band", band, { tone: toneFor(bmi) }],
          ["Healthy weight for this height", range],
        ]),
        B.notice(
          "info",
          "A screening estimate, not a diagnosis.",
          "BMI does not measure body fat or account for muscle, age or body shape.",
        ),
      ],
    }
  },
})
