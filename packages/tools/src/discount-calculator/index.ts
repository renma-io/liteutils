import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const LADDER = [10, 20, 25, 30, 40, 50] as const

export default defineCompute(meta, {
  compute: (values) => {
    try {
      if (!Number.isFinite(values.price) || values.price < 0) {
        throw new Error("The list price must be zero or more.")
      }
      if (!Number.isFinite(values.discount) || values.discount < 0 || values.discount > 100) {
        throw new Error("The discount must be between 0% and 100%.")
      }
      if (!Number.isFinite(values.tax) || values.tax < 0 || values.tax > 100) {
        throw new Error("The tax rate must be between 0% and 100%.")
      }
      const money = (value: number): string => fmt.currency(value, values.currency)
      const saved = (values.price * values.discount) / 100
      const sale = values.price - saved
      const tax = (sale * values.tax) / 100
      const final = sale + tax
      if (![saved, sale, tax, final].every(Number.isFinite)) {
        throw new Error("Those amounts are too large to calculate.")
      }
      return {
        primaryText: money(final),
        blocks: [
          B.metric("Final price", money(final), {
            caption: `${money(values.price)} list · ${fmt.number(values.discount, 4)}% off · ${fmt.number(values.tax, 4)}% tax`,
          }),
          B.stats([
            ["Sale price", money(sale)],
            ["You save", money(saved)],
            ["Tax", money(tax)],
            ["Effective discount", `${fmt.number(values.discount, 4)}%`],
          ]),
          B.table(
            [
              { label: "Discount", align: "end" },
              { label: "Sale price", align: "end" },
              { label: "Final price", align: "end" },
            ],
            LADDER.map((percent) => {
              const reduced = values.price * (1 - percent / 100)
              return [`${percent}%`, money(reduced), money(reduced * (1 + values.tax / 100))]
            }),
            { title: "Common discounts on this price", csvName: "discounts.csv" },
          ),
          B.notice(
            "info",
            "The order of discount and tax matters.",
            "This page takes the discount first and then adds tax to the sale price. A tax-inclusive price should leave the tax field at zero.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the price and rates.",
            cause instanceof Error ? cause.message : "The discount could not be calculated.",
          ),
        ],
      }
    }
  },
})
