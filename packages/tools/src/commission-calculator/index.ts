import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const SALE_LADDER = [1000, 2500, 5000, 10000] as const

const error = (body: string) => ({
  blocks: [B.notice("error", "Check the commission inputs.", body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    try {
      for (const [label, value] of [
        ["Sale amount", values.saleAmount],
        ["Commission rate", values.commissionRate],
        ["Agent split", values.agentSplit],
      ] as const) {
        if (!Number.isFinite(value) || value < 0) {
          throw new Error(`${label} must be zero or more.`)
        }
      }
      if (values.commissionRate > 100) {
        throw new Error("Commission rate must be 100% or less.")
      }
      if (values.agentSplit > 100) {
        throw new Error("Agent split must be 100% or less.")
      }
      const money = (value: number): string => fmt.currency(value, values.currency)
      const gross = values.saleAmount * (values.commissionRate / 100)
      const agent = gross * (values.agentSplit / 100)
      const brokerage = gross - agent
      if (![gross, agent, brokerage].every(Number.isFinite)) {
        throw new Error("Those figures are too large to calculate.")
      }

      return {
        primaryText: `${money(gross)} commission · ${money(agent)} agent share`,
        blocks: [
          B.metric("Commission", money(gross), {
            caption: `${money(values.saleAmount)} sale · ${fmt.number(values.commissionRate, 4)}% rate`,
          }),
          B.stats([
            ["Sale amount", money(values.saleAmount)],
            ["Commission rate", `${fmt.number(values.commissionRate, 4)}%`],
            ["Gross commission", money(gross)],
            ["Agent share", money(agent)],
            ["Brokerage share", money(brokerage)],
          ]),
          B.table(
            [
              { label: "Sale amount", align: "end" },
              { label: "Commission", align: "end" },
              { label: "Agent share", align: "end" },
            ],
            SALE_LADDER.map((sale) => {
              const commission = sale * (values.commissionRate / 100)
              return [money(sale), money(commission), money(commission * (values.agentSplit / 100))]
            }),
            { title: "Commission at other sale amounts", csvName: "commission-scenarios.csv" },
          ),
          B.notice(
            "info",
            "Before tax and deductions.",
            "This uses one flat rate and split. Real agreements may use tiers, caps, draw or bonuses, and tax and payroll deductions are not included. It is not payroll, tax or legal advice.",
          ),
        ],
      }
    } catch (cause) {
      return error(
        cause instanceof Error ? cause.message : "The commission could not be calculated.",
      )
    }
  },
})
