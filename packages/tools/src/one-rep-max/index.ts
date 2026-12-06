import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const fixed = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : "—"

const decimal = (value: number, digits = 1): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)

const whole = (value: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(value))

const invalid = (title: string, body: string) => ({
  blocks: [B.notice("error", title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const { weight, reps } = values
    if (!Number.isFinite(weight) || weight <= 0) {
      return invalid("Check the weight.", "Weight must be greater than zero.")
    }
    if (!Number.isInteger(reps) || reps < 1 || reps > 30) {
      return invalid("Check the reps.", "Reps must be a whole number between 1 and 30.")
    }

    const epley = weight * (1 + reps / 30)
    const brzycki = weight * (36 / (37 - reps))
    const lombardi = weight * reps ** 0.1
    const average = (epley + brzycki + lombardi) / 3
    const averageText = `${fixed(average, 1)} kg`
    const loads = [95, 90, 85, 80, 75, 70].map(
      (percent) => [`${percent}%`, `${fixed((average * percent) / 100, 1)} kg`] as const,
    )

    return {
      primaryText: `Estimated 1RM: ${averageText}`,
      blocks: [
        B.metric("Estimated 1RM", averageText, {
          caption: `${decimal(weight, 1)} kg × ${whole(reps)} ${reps === 1 ? "rep" : "reps"} · average of three formulas`,
        }),
        B.table(
          ["Formula", "Estimate"],
          [
            ["Epley", `${fixed(epley, 1)} kg`],
            ["Brzycki", `${fixed(brzycki, 1)} kg`],
            ["Lombardi", `${fixed(lombardi, 1)} kg`],
            ["Average", averageText],
          ],
        ),
        B.table(["Intensity", "Training load"], loads, { title: "Training loads" }),
        B.notice(
          "info",
          "1RM formulas are estimates.",
          "They are least reliable above 10 reps, and every formula assumes a genuine max-effort set with the same technique. Leave a rep or two in reserve in training.",
        ),
      ],
    }
  },
})
