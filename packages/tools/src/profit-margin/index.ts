import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const fixed = (value: number, digits = 2): string =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)

const percentText = (value: number): string => `${fixed(value, 2)}%`

const error = (title: string, body: string) => ({
  blocks: [B.notice("error" as const, title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    if (!Number.isFinite(values.cost) || values.cost < 0) {
      return error("Check the cost.", "Cost cannot be negative.")
    }
    if (!Number.isFinite(values.price) || values.price <= 0) {
      return error("Check the selling price.", "Selling price must be above zero.")
    }

    const profit = values.price - values.cost
    const margin = (profit / values.price) * 100
    const markup = values.cost === 0 ? Number.POSITIVE_INFINITY : (profit / values.cost) * 100
    const marginText = percentText(margin)
    const markupText = Number.isFinite(markup) ? percentText(markup) : "n/a (no cost)"
    const tone = profit > 0 ? "good" : profit < 0 ? "bad" : "neutral"

    return {
      primaryText: `${marginText} margin · ${fmt.currency(profit, "USD")} profit · ${markupText} markup`,
      blocks: [
        B.metric("Margin", marginText, {
          caption: `${fmt.currency(profit, "USD")} profit on ${fmt.currency(values.price, "USD")}`,
          tone,
        }),
        B.stats([
          ["Profit", fmt.currency(profit, "USD"), { tone }],
          ["Markup", markupText],
          ["Cost", fmt.currency(values.cost, "USD")],
          ["Selling price", fmt.currency(values.price, "USD")],
        ]),
        B.notice(
          "info",
          "Margin is profit ÷ price. Markup is profit ÷ cost.",
          "Margin compares profit with the price; markup compares it with the cost. Use margin for pricing reports and markup when adding a target return to a cost.",
        ),
      ],
    }
  },
})
