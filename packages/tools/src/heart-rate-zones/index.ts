import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const whole = (value: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(value))

const ZONES = [
  [1, 0.5, 0.6, "Very light"],
  [2, 0.6, 0.7, "Light"],
  [3, 0.7, 0.8, "Moderate"],
  [4, 0.8, 0.9, "Hard"],
  [5, 0.9, 1, "Maximum"],
] as const

const invalid = (title: string, body: string) => ({
  blocks: [B.notice("error", title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const method = values.method === "max" ? "max" : "age"
    const resting = Math.max(0, values.restingHr)
    let maxHr: number
    let source: string
    if (method === "max") {
      maxHr = values.maxHr
      source = "entered max HR"
    } else {
      if (!Number.isInteger(values.age) || values.age < 10 || values.age > 100) {
        return invalid("Check the age.", "Age must be a whole number between 10 and 100.")
      }
      maxHr = 220 - values.age
      source = `220 − ${whole(values.age)}`
    }
    if (!Number.isFinite(maxHr) || maxHr < 100 || maxHr > 230) {
      return invalid("Check the max HR.", "Max HR must be between 100 and 230 bpm.")
    }
    if (!Number.isFinite(resting) || resting >= maxHr) {
      return invalid("Check the resting HR.", "Resting HR must be lower than max HR.")
    }

    const reserve = maxHr - resting
    const rows = ZONES.map(([zone, low, high, label]) => {
      const lowBpm = Math.round(resting + reserve * low)
      const highBpm = Math.round(resting + reserve * high)
      return [
        String(zone),
        `${Math.round(low * 100)}–${Math.round(high * 100)}%`,
        `${lowBpm}–${highBpm} bpm`,
        label,
      ] as const
    })
    const maxText = `${whole(maxHr)} bpm`

    return {
      primaryText: `Max HR: ${maxText} (${source})`,
      blocks: [
        B.metric("Max HR", maxText, {
          caption: `${source} · reserve ${whole(reserve)} bpm`,
        }),
        B.table(["Zone", "Intensity", "Heart rate", "Effort"], rows),
        B.notice(
          "info",
          "Training zones are estimates, not medical advice.",
          "Max-HR formulas vary from person to person. Use the ranges as a starting point and adjust by how the effort actually feels.",
        ),
      ],
    }
  },
})
