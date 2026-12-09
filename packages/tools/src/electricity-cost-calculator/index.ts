import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const PERIODS = [
  { label: "One day", days: 1 },
  { label: "One week", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "One year", days: 365 },
] as const

export default defineCompute(meta, {
  compute: (values) => {
    try {
      for (const [label, value] of [
        ["Power", values.watts],
        ["Device count", values.quantity],
        ["Hours a day", values.hoursPerDay],
        ["Days", values.days],
        ["Electricity rate", values.rate],
      ] as const) {
        if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be zero or more.`)
      }
      if (values.hoursPerDay > 24) throw new Error("A device cannot run more than 24 hours a day.")
      if (values.quantity < 1) throw new Error("Use at least one device.")
      const money = (value: number): string => fmt.currency(value, values.currency)
      const kwhPerDay = (values.watts * values.quantity * values.hoursPerDay) / 1000
      const energy = kwhPerDay * values.days
      const cost = energy * values.rate
      if (![kwhPerDay, energy, cost].every(Number.isFinite)) {
        throw new Error("Those values are too large to calculate.")
      }
      return {
        primaryText: money(cost),
        blocks: [
          B.metric("Cost", money(cost), {
            caption: `${fmt.number(energy, 4)} kWh over ${fmt.number(values.days, 0)} ${values.days === 1 ? "day" : "days"} at ${money(values.rate)}/kWh`,
          }),
          B.stats([
            ["Energy", `${fmt.number(energy, 4)} kWh`],
            ["Per day", money(kwhPerDay * values.rate)],
            ["Per 30 days", money(kwhPerDay * 30 * values.rate)],
            ["Per year", money(kwhPerDay * 365 * values.rate)],
            [
              "Load",
              `${fmt.number(values.watts * values.quantity, 0)} W · ${fmt.number(values.hoursPerDay, 2)} h/day`,
            ],
          ]),
          B.table(
            [
              { label: "Period" },
              { label: "Energy", align: "end" },
              { label: "Cost", align: "end" },
            ],
            PERIODS.map((period) => [
              period.label,
              `${fmt.number(kwhPerDay * period.days, 4)} kWh`,
              money(kwhPerDay * period.days * values.rate),
            ]),
            { title: "What the same load costs over time", csvName: "electricity-cost.csv" },
          ),
          B.notice(
            "info",
            "A rated-watt estimate.",
            "Real appliances cycle, dim or use standby power, so the meter can differ. Use a plug-in energy monitor for a bill you can check line by line.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the power figures.",
            cause instanceof Error
              ? cause.message
              : "The electricity cost could not be calculated.",
          ),
        ],
      }
    }
  },
})
