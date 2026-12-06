import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const fixed = (value: number, digits = 2): string =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)

const percentText = (value: number): string => `${fixed(value, 2)}%`

const yearLabel = (years: number): string =>
  `${fmt.number(years, 2)} ${years === 1 ? "year" : "years"}`

export default defineCompute(meta, {
  compute: (values) => {
    if (!Number.isFinite(values.target) || values.target <= 0) {
      return {
        blocks: [B.notice("error", "Check the target.", "Enter a savings target above zero.")],
      }
    }
    if (!Number.isFinite(values.current) || values.current < 0) {
      return {
        blocks: [
          B.notice("error", "Check the current savings.", "Current savings cannot be negative."),
        ],
      }
    }
    if (!Number.isFinite(values.annualRate) || values.annualRate < 0) {
      return {
        blocks: [
          B.notice("error", "Check the annual rate.", "The annual rate cannot be negative."),
        ],
      }
    }
    if (!Number.isFinite(values.years) || values.years <= 0) {
      return {
        blocks: [B.notice("error", "Check the years.", "Enter a number of years above zero.")],
      }
    }
    const months = Math.round(values.years * 12)
    if (months < 1) {
      return {
        blocks: [B.notice("error", "Check the years.", "Enter at least one month to save.")],
      }
    }

    const monthlyRate = values.annualRate / 100 / 12
    const currentFuture = values.current * (1 + monthlyRate) ** months
    const annuityFactor =
      monthlyRate === 0 ? months : ((1 + monthlyRate) ** months - 1) / monthlyRate
    const required = (values.target - currentFuture) / annuityFactor
    const monthly = Math.max(0, required)
    const totalContributions = monthly * months
    const projected = currentFuture + monthly * annuityFactor
    const interest = projected - values.current - totalContributions
    const interestOnStarting = currentFuture - values.current
    const interestOnContributions = interest - interestOnStarting
    const monthlyText = fmt.currency(monthly, "USD")

    return {
      primaryText: monthlyText,
      blocks: [
        B.metric("Monthly contribution", monthlyText, {
          caption: `To reach ${fmt.currency(values.target, "USD")} in ${yearLabel(values.years)} at ${percentText(values.annualRate)}`,
        }),
        B.stats([
          ["Target", `${fmt.currency(values.target, "USD")} in ${yearLabel(values.years)}`],
          ["Starting balance", fmt.currency(values.current, "USD")],
          ["Your contributions", fmt.currency(totalContributions, "USD")],
          ["Interest on savings", fmt.currency(interestOnStarting, "USD")],
          ["Interest on contributions", fmt.currency(interestOnContributions, "USD")],
          ["Interest earned", fmt.currency(interest, "USD")],
          ["Projected balance", fmt.currency(projected, "USD")],
        ]),
        monthly === 0
          ? currentFuture >= values.target
            ? B.notice(
                "info",
                "No extra monthly saving needed.",
                "Your current savings should reach the target without extra contributions.",
              )
            : B.notice(
                "info",
                "Target already covered.",
                "The target is already covered by the starting balance and interest.",
              )
          : B.notice(
              "info",
              "Contribute at the end of each month.",
              "Round up if you want a small buffer for fees or a lower-than-expected rate.",
            ),
      ],
    }
  },
})
