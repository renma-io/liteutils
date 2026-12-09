import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const percentText = (fraction: number): string => `${fmt.number(fraction * 100, 4)}%`

const error = (body: string) => ({
  blocks: [B.notice("error", "Check the break-even inputs.", body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    try {
      for (const [label, value] of [
        ["Fixed costs", values.fixedCosts],
        ["Variable cost", values.variableCost],
        ["Price", values.price],
      ] as const) {
        if (!Number.isFinite(value) || value < 0) {
          throw new Error(`${label} must be zero or more.`)
        }
      }
      if (values.price <= 0) throw new Error("Price must be above zero.")
      if (values.price <= values.variableCost) {
        throw new Error("Price must be above variable cost.")
      }
      const contribution = values.price - values.variableCost
      const margin = contribution / values.price
      const exactUnits = values.fixedCosts / contribution
      if (!Number.isFinite(exactUnits) || exactUnits > Number.MAX_SAFE_INTEGER) {
        throw new Error("Those figures are too large to calculate.")
      }
      const units = Math.ceil(exactUnits)
      const breakEvenRevenue = exactUnits * values.price
      if (!Number.isFinite(breakEvenRevenue)) {
        throw new Error("Those figures are too large to calculate.")
      }
      const money = (value: number): string => fmt.currency(value, values.currency)
      const ladder = [
        ...new Set(
          units === 0
            ? [0, 100, 500, 1000]
            : [Math.max(1, Math.floor(units / 2)), units, units * 2, units * 3],
        ),
      ]

      return {
        primaryText: `${fmt.number(units, 0)} units to break even · ${money(breakEvenRevenue)} revenue`,
        blocks: [
          B.metric("Break-even units", fmt.number(units, 0), {
            caption: `${money(breakEvenRevenue)} revenue · ${percentText(margin)} contribution margin`,
          }),
          B.stats([
            ["Contribution per unit", money(contribution)],
            ["Contribution margin", percentText(margin)],
            ["Break-even revenue", money(breakEvenRevenue)],
            ["Exact units", fmt.number(exactUnits, 2)],
            ["Fixed costs", money(values.fixedCosts)],
          ]),
          B.table(
            [
              { label: "Units", align: "end" },
              { label: "Revenue", align: "end" },
              { label: "Total cost", align: "end" },
              { label: "Profit", align: "end" },
            ],
            ladder.map((volume) => {
              const revenue = volume * values.price
              const total = values.fixedCosts + volume * values.variableCost
              return [fmt.number(volume, 0), money(revenue), money(total), money(revenue - total)]
            }),
            { title: "Profit at different volumes", csvName: "break-even-scenarios.csv" },
          ),
          B.notice(
            "info",
            "A planning calculation, not a forecast.",
            "It assumes fixed costs and per-unit costs stay constant. Tax, financing, owner pay and demand are not modelled, so check the assumptions against your own accounts.",
          ),
        ],
      }
    } catch (cause) {
      return error(
        cause instanceof Error ? cause.message : "The break-even point could not be calculated.",
      )
    }
  },
})
