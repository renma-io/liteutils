import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const MARKUP_LADDER = [10, 25, 50, 100] as const

const percentText = (fraction: number): string => `${fmt.number(fraction * 100, 4)}%`

const error = (body: string) => ({
  blocks: [B.notice("error", "Check the cost and markup.", body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    try {
      if (!Number.isFinite(values.cost) || values.cost < 0) {
        throw new Error("Cost must be zero or more.")
      }
      if (!Number.isFinite(values.markupPercent) || values.markupPercent < 0) {
        throw new Error("Markup must be zero or more.")
      }
      if (values.markupPercent > 100_000) {
        throw new Error("Markup must be 100,000% or less.")
      }
      const money = (value: number): string => fmt.currency(value, values.currency)
      const price = values.cost * (1 + values.markupPercent / 100)
      const profit = price - values.cost
      if (![price, profit].every(Number.isFinite)) {
        throw new Error("Those figures are too large to calculate.")
      }
      const margin = price > 0 ? profit / price : undefined
      const marginText = margin === undefined ? "n/a (no cost)" : percentText(margin)

      return {
        primaryText: `${money(price)} selling price · ${money(profit)} profit · ${margin === undefined ? "margin n/a" : `${percentText(margin)} margin`}`,
        blocks: [
          B.metric("Selling price", money(price), {
            caption: `${fmt.number(values.markupPercent, 4)}% markup on ${money(values.cost)} cost`,
          }),
          B.stats([
            ["Cost", money(values.cost)],
            ["Profit", money(profit)],
            ["Markup", `${fmt.number(values.markupPercent, 4)}%`],
            ["Margin", marginText],
          ]),
          B.table(
            [
              { label: "Markup", align: "end" },
              { label: "Selling price", align: "end" },
              { label: "Profit", align: "end" },
              { label: "Margin", align: "end" },
            ],
            MARKUP_LADDER.map((markup) => {
              const ladderPrice = values.cost * (1 + markup / 100)
              const ladderProfit = ladderPrice - values.cost
              return [
                `${markup}%`,
                money(ladderPrice),
                money(ladderProfit),
                ladderPrice > 0 ? percentText(ladderProfit / ladderPrice) : "n/a",
              ]
            }),
            { title: "Price and margin at other markups", csvName: "markup-scenarios.csv" },
          ),
          B.notice(
            "info",
            "Markup is not margin.",
            "Markup compares profit with cost; margin compares profit with price. This page uses the figures you enter and does not include tax, payment fees or a target margin.",
          ),
        ],
      }
    } catch (cause) {
      return error(cause instanceof Error ? cause.message : "The markup could not be calculated.")
    }
  },
})
