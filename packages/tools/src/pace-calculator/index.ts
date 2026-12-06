import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const STANDARD_RACES = [
  ["5K", 5],
  ["10K", 10],
  ["Half marathon", 21.0975],
  ["Marathon", 42.195],
] as const

const positive = (value: number, label: string): number => {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label} must be greater than zero.`)
  return value
}

const fixed = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : "—"

const decimal = (value: number, digits = 1): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)

const duration = (totalSeconds: number): string => {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${minutes}:${String(remainder).padStart(2, "0")}`
}

const parsePace = (value: string): number | undefined => {
  const match = /^(\d{1,3}):([0-5]\d)$/u.exec(value.trim())
  if (match === null) return undefined
  return Number(match[1]) * 60 + Number(match[2])
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const distance = positive(values.distance, "Distance")
      const unit = values.distanceUnit === "mi" ? "mi" : "km"
      const distanceKm = unit === "mi" ? distance * 1.609344 : distance

      let totalSeconds: number
      let paceSecPerKm: number
      if (values.mode === "pace") {
        const paceSeconds = parsePace(values.pace)
        if (paceSeconds === undefined || paceSeconds <= 0) {
          return {
            blocks: [
              B.notice(
                "error",
                "Check the pace.",
                "Enter pace as minutes:seconds, for example 5:00.",
              ),
            ],
          }
        }
        paceSecPerKm = unit === "mi" ? paceSeconds / 1.609344 : paceSeconds
        totalSeconds = paceSeconds * distance
      } else {
        totalSeconds = values.hours * 3600 + values.minutes * 60 + values.seconds
        if (totalSeconds <= 0) {
          return {
            blocks: [
              B.notice(
                "error",
                "Check the finish time.",
                "Add a finish time, or switch to time from pace.",
              ),
            ],
          }
        }
        paceSecPerKm = totalSeconds / distanceKm
      }

      const paceSecPerUnit = unit === "mi" ? paceSecPerKm * 1.609344 : paceSecPerKm
      const paceSecPerMile = paceSecPerKm * 1.609344
      const speedKmh = 3600 / paceSecPerKm
      const speedMph = 3600 / paceSecPerMile
      const otherUnit = unit === "mi" ? "km" : "mi"
      const otherPace = unit === "mi" ? paceSecPerKm : paceSecPerMile
      const paceText = `${duration(paceSecPerUnit)} /${unit}`

      return {
        primaryText: paceText,
        blocks: [
          B.metric("Pace", paceText, {
            caption: `${duration(otherPace)} /${otherUnit} · ${fixed(speedKmh, 1)} km/h · ${fixed(speedMph, 1)} mph`,
          }),
          B.stats([
            ["Speed", `${fixed(speedKmh, 1)} km/h · ${fixed(speedMph, 1)} mph`],
            ["Finish", `${duration(totalSeconds)} over ${decimal(distance, 2)} ${unit}`],
            ["Distance", `${decimal(distance, 2)} ${unit} (${decimal(distanceKm, 2)} km)`],
          ]),
          B.table(
            [
              { label: "Race" },
              { label: "Distance", align: "end" },
              { label: "Even finish", align: "end" },
            ],
            STANDARD_RACES.map(([name, raceKm]) => [
              name,
              `${fixed(raceKm, 2)} km`,
              duration(paceSecPerKm * raceKm),
            ]),
            { title: "Even splits", csvName: "race-splits.csv" },
          ),
          B.notice(
            "info",
            "Even effort, not a prediction.",
            "Hills, heat and fatigue change real splits. Use these as a pacing target for a flat course.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the distance.",
            cause instanceof Error ? cause.message : "The pace could not be calculated.",
          ),
        ],
      }
    }
  },
})
