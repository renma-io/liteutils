import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const yearPoints = (years: number): ReadonlyArray<number> => {
  if (years <= 20) {
    const points: Array<number> = []
    for (let year = 0; year < Math.floor(years); year += 1) points.push(year)
    points.push(years)
    return points
  }
  const step = Math.ceil(years / 10)
  const points: Array<number> = [0]
  for (let year = step; year < years; year += step) points.push(year)
  points.push(years)
  return points
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      for (const [label, value] of [
        ["Principal", values.principal],
        ["Rate", values.rate],
        ["Time", values.years],
      ] as const) {
        if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be zero or more.`)
      }
      if (values.rate > 1000) throw new Error("Use an annual rate of at most 1000%.")
      if (values.years > 200) throw new Error("Use a time of at most 200 years.")
      const money = (value: number): string => fmt.currency(value, values.currency)
      const interest = (values.principal * values.rate * values.years) / 100
      const total = values.principal + interest
      const perYear = (values.principal * values.rate) / 100
      if (![interest, total, perYear].every(Number.isFinite)) {
        throw new Error("Those figures are too large to calculate.")
      }
      return {
        primaryText: money(interest),
        blocks: [
          B.metric("Simple interest", money(interest), {
            caption: `${money(values.principal)} at ${fmt.number(values.rate, 4)}% for ${fmt.number(values.years, 4)} years`,
          }),
          B.stats([
            ["Total balance", money(total)],
            ["Principal", money(values.principal)],
            ["Interest per year", money(perYear)],
            ["Rate", `${fmt.number(values.rate, 4)}%`],
            ["Time", `${fmt.number(values.years, 4)} years`],
          ]),
          B.table(
            [
              { label: "Year", align: "end" },
              { label: "Interest to date", align: "end" },
              { label: "Balance", align: "end" },
            ],
            yearPoints(values.years).map((year) => [
              fmt.number(year, 2),
              money((values.principal * values.rate * year) / 100),
              money(values.principal + (values.principal * values.rate * year) / 100),
            ]),
            { title: "Interest and balance over time", csvName: "simple-interest.csv" },
          ),
          B.notice(
            "info",
            "No compounding here.",
            "The interest is always based on the original principal. If interest is added to the balance and earns more interest, use a compound-interest calculator instead.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the interest figures.",
            cause instanceof Error ? cause.message : "The interest could not be calculated.",
          ),
        ],
      }
    }
  },
})
