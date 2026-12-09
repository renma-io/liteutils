import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const percent = (fraction: number): string => `${fmt.number(fraction * 100, 4)}%`

const yearPoints = (years: number): ReadonlyArray<number> => {
  if (years <= 20) return Array.from({ length: Math.floor(years) + 1 }, (_, index) => index)
  const step = Math.ceil(years / 10)
  const points: Array<number> = []
  for (let year = 0; year <= years; year += step) points.push(year)
  if (points.at(-1) !== years) points.push(years)
  return points
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      if (!Number.isFinite(values.amount) || values.amount < 0) {
        throw new Error("The amount must be zero or more.")
      }
      const money = (value: number): string => fmt.currency(value, values.currency)

      if (values.mode === "cpi") {
        if (
          !Number.isFinite(values.startCpi) ||
          !Number.isFinite(values.endCpi) ||
          values.startCpi <= 0 ||
          values.endCpi <= 0
        ) {
          throw new Error("Both CPI values must be greater than zero.")
        }
        const factor = values.endCpi / values.startCpi
        const adjusted = values.amount * factor
        if (![factor, adjusted].every(Number.isFinite)) {
          throw new Error("Those CPI values are too far apart to compare.")
        }
        return {
          primaryText: money(adjusted),
          blocks: [
            B.metric("Adjusted value", money(adjusted), {
              caption: `${money(values.amount)} at CPI ${fmt.number(values.startCpi, 4)} → ${fmt.number(values.endCpi, 4)}`,
            }),
            B.stats([
              ["Total inflation", percent(factor - 1)],
              ["Value multiple", `${fmt.number(factor, 4)}×`],
              ["Starting CPI", fmt.number(values.startCpi, 4)],
              ["Ending CPI", fmt.number(values.endCpi, 4)],
            ]),
            B.table(
              [
                { label: "Point" },
                { label: "CPI", align: "end" },
                { label: "Value", align: "end" },
              ],
              [
                ["Start", fmt.number(values.startCpi, 4), money(values.amount)],
                ["End", fmt.number(values.endCpi, 4), money(adjusted)],
              ],
              { title: "The two index points", csvName: "inflation-cpi.csv" },
            ),
            B.notice(
              "info",
              "Use a consistent CPI series.",
              "The comparison is only meaningful when both values come from the same index and base year. It measures price change, not a guarantee about any single product.",
            ),
          ],
        }
      }

      if (!Number.isFinite(values.rate) || values.rate <= -100) {
        throw new Error("The average rate must be greater than −100% a year.")
      }
      if (!Number.isFinite(values.years) || values.years < 0) {
        throw new Error("The number of years must be zero or more.")
      }
      const factor = (1 + values.rate / 100) ** values.years
      if (!Number.isFinite(factor) || factor === 0) {
        throw new Error("That rate and period produce a factor this page cannot show.")
      }
      const future = values.amount * factor
      const purchasing = values.amount / factor
      if (![future, purchasing].every(Number.isFinite)) {
        throw new Error("Those figures are too large to calculate.")
      }
      return {
        primaryText: money(future),
        blocks: [
          B.metric("Future cost", money(future), {
            caption: `${money(values.amount)} after ${fmt.number(values.years, 0)} years at ${fmt.number(values.rate, 4)}% a year`,
          }),
          B.stats([
            ["Purchasing power", money(purchasing)],
            ["Total inflation", percent(factor - 1)],
            ["Value multiple", `${fmt.number(factor, 4)}×`],
            ["Average rate", `${fmt.number(values.rate, 4)}%`],
          ]),
          B.table(
            [
              { label: "Year", align: "end" },
              { label: "Future cost", align: "end" },
              { label: "Purchasing power", align: "end" },
            ],
            yearPoints(values.years).map((year) => {
              const yearlyFactor = (1 + values.rate / 100) ** year
              return [
                fmt.number(year, 0),
                money(values.amount * yearlyFactor),
                money(values.amount / yearlyFactor),
              ]
            }),
            { title: "Prices and purchasing power over time", csvName: "inflation-path.csv" },
          ),
          B.notice(
            "info",
            "One steady rate.",
            "Real inflation changes every year. Use the CPI method for two measured points, or try a few rates to see a range instead of a single forecast.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the inflation figures.",
            cause instanceof Error
              ? cause.message
              : "The inflation comparison could not be calculated.",
          ),
        ],
      }
    }
  },
})
