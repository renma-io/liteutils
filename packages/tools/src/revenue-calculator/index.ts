import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const UNIT_LADDER = [100, 250, 500, 1000] as const

const error = (body: string) => ({
  blocks: [B.notice("error", "Check the revenue inputs.", body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    try {
      for (const [label, value] of [
        ["Units sold", values.unitsSold],
        ["Price per unit", values.pricePerUnit],
        ["Refunds", values.refunds],
      ] as const) {
        if (!Number.isFinite(value) || value < 0) {
          throw new Error(`${label} must be zero or more.`)
        }
      }
      if (!Number.isInteger(values.unitsSold)) {
        throw new Error("Units sold must be a whole number.")
      }
      if (values.unitsSold > 1_000_000_000) {
        throw new Error("Units sold must be 1,000,000,000 or less.")
      }
      if (values.pricePerUnit > 1_000_000_000) {
        throw new Error("Price per unit must be 1,000,000,000 or less.")
      }
      if (values.refunds > 1_000_000_000_000) {
        throw new Error("Refunds must be 1,000,000,000,000 or less.")
      }
      const money = (value: number): string => fmt.currency(value, values.currency)
      const gross = values.unitsSold * values.pricePerUnit
      const net = gross - values.refunds
      if (![gross, net].every(Number.isFinite)) {
        throw new Error("Those figures are too large to calculate.")
      }
      const average = values.unitsSold > 0 ? net / values.unitsSold : undefined

      return {
        primaryText: `${money(net)} net revenue from ${fmt.number(values.unitsSold, 0)} units`,
        blocks: [
          B.metric("Net revenue", money(net), {
            caption: `${fmt.number(values.unitsSold, 0)} units · ${money(gross)} gross`,
            tone: net < 0 ? "bad" : "neutral",
          }),
          B.stats([
            ["Gross revenue", money(gross)],
            ["Refunds", money(values.refunds)],
            ["Net revenue", money(net)],
            ["Average per unit", average === undefined ? "n/a (no units)" : money(average)],
          ]),
          B.table(
            [
              { label: "Units", align: "end" },
              { label: "Gross revenue", align: "end" },
              { label: "Net revenue", align: "end" },
            ],
            UNIT_LADDER.map((units) => {
              const ladderGross = units * values.pricePerUnit
              return [fmt.number(units, 0), money(ladderGross), money(ladderGross - values.refunds)]
            }),
            { title: "Revenue at other volumes", csvName: "revenue-scenarios.csv" },
          ),
          B.notice(
            "info",
            "Revenue is not profit.",
            "This measures money from sales before the cost of goods, shipping, payment fees and tax. Refunds are subtracted as the money amount you enter, not as units.",
          ),
        ],
      }
    } catch (cause) {
      return error(cause instanceof Error ? cause.message : "The revenue could not be calculated.")
    }
  },
})
