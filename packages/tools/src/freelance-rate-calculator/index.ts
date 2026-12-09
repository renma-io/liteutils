import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const SCENARIOS = [15, 20, 25, 30, 35, 40] as const

export default defineCompute(meta, {
  compute: (values) => {
    try {
      for (const [label, value] of [
        ["Income", values.income],
        ["Expenses", values.expenses],
        ["Tax", values.taxRate],
        ["Billable hours", values.hoursPerWeek],
        ["Billable weeks", values.weeksPerYear],
      ] as const) {
        if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be zero or more.`)
      }
      if (values.taxRate >= 100) throw new Error("The tax set-aside must stay below 100%.")
      if (values.hoursPerWeek <= 0) throw new Error("Use at least some billable hours a week.")
      if (values.weeksPerYear <= 0) throw new Error("Use at least one billable week a year.")
      const money = (value: number): string => fmt.currency(value, values.currency)
      const required = (values.income + values.expenses) / (1 - values.taxRate / 100)
      const hours = values.hoursPerWeek * values.weeksPerYear
      const hourly = required / hours
      if (![required, hours, hourly].every(Number.isFinite)) {
        throw new Error("Those figures are too large to calculate.")
      }
      return {
        primaryText: money(hourly),
        blocks: [
          B.metric("Hourly rate", money(hourly), {
            caption: `${fmt.number(hours, 0)} billable hours a year · ${fmt.number(values.taxRate, 4)}% tax reserve`,
          }),
          B.stats([
            ["Revenue target", money(required)],
            ["Billable hours", fmt.number(hours, 0)],
            ["Day rate (8 h)", money(hourly * 8)],
            ["Week rate", money(hourly * values.hoursPerWeek)],
            ["Monthly revenue", money(required / 12)],
            ["Tax reserve", money(required - values.income - values.expenses)],
          ]),
          B.table(
            [
              { label: "Billable hours a week", align: "end" },
              { label: "Hourly rate", align: "end" },
              { label: "Day rate", align: "end" },
            ],
            SCENARIOS.map((scenario) => {
              const rate = required / (scenario * values.weeksPerYear)
              return [fmt.number(scenario, 0), money(rate), money(rate * 8)]
            }),
            { title: "How the rate moves with billable hours", csvName: "freelance-rates.csv" },
          ),
          B.notice(
            "info",
            "A target, not a quote.",
            "Clients also pay for outcomes, risk and demand. Treat this as the floor that covers your costs and chosen income, then price the work itself.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the income and hours.",
            cause instanceof Error ? cause.message : "The freelance rate could not be calculated.",
          ),
        ],
      }
    }
  },
})
