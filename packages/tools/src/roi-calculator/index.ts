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
    if (!Number.isFinite(values.initial) || values.initial <= 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the initial investment.",
            "Initial investment must be above zero.",
          ),
        ],
      }
    }
    if (!Number.isFinite(values.final) || values.final < 0) {
      return {
        blocks: [B.notice("error", "Check the final value.", "Final value cannot be negative.")],
      }
    }
    if (!Number.isFinite(values.years) || values.years <= 0) {
      return {
        blocks: [
          B.notice("error", "Check the holding period.", "Holding period must be above zero."),
        ],
      }
    }

    const gain = values.final - values.initial
    const roi = (gain / values.initial) * 100
    const annualized = ((values.final / values.initial) ** (1 / values.years) - 1) * 100
    const roiText = percentText(roi)
    const annualizedText = percentText(annualized)
    const tone = gain > 0 ? "good" : gain < 0 ? "bad" : "neutral"

    return {
      primaryText: roiText,
      blocks: [
        B.metric("ROI", roiText, {
          caption: `${fmt.currency(gain, "USD")} gain on ${fmt.currency(values.initial, "USD")}`,
          tone,
        }),
        B.stats([
          ["Gain/loss", fmt.currency(gain, "USD"), { tone }],
          ["Annualized ROI", annualizedText],
          ["Holding period", yearLabel(values.years)],
        ]),
        B.notice(
          "info",
          "Annualized return assumes steady compounding.",
          `It spreads the total return evenly over ${yearLabel(values.years)}; it does not account for inflation, fees or taxes.`,
        ),
      ],
    }
  },
})
