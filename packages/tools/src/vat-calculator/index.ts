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
    if (!Number.isFinite(values.amount) || values.amount < 0) {
      return error("Check the amount.", "The amount cannot be negative.")
    }
    if (!Number.isFinite(values.rate) || values.rate < 0) {
      return error("Check the tax rate.", "The tax rate cannot be negative.")
    }

    const removing = values.mode === "remove"
    const net = removing ? values.amount / (1 + values.rate / 100) : values.amount
    const tax = removing ? values.amount - net : values.amount * (values.rate / 100)
    const gross = removing ? values.amount : values.amount + tax
    const rate = percentText(values.rate)
    const netText = fmt.currency(net, "USD")
    const taxText = fmt.currency(tax, "USD")
    const grossText = fmt.currency(gross, "USD")

    return {
      primaryText: `${netText} net · ${taxText} tax · ${grossText} gross`,
      blocks: [
        B.metric("Tax", taxText, {
          caption: removing
            ? `Removed ${rate} tax from ${fmt.currency(values.amount, "USD")}`
            : `Added ${rate} tax to ${fmt.currency(values.amount, "USD")}`,
        }),
        B.stats([
          ["Net", netText],
          ["Tax", taxText],
          ["Gross", grossText],
          ["Rate", rate],
        ]),
        B.notice(
          "info",
          removing
            ? "Tax is removed from a tax-inclusive amount."
            : "Tax is added to a net amount.",
          removing
            ? "The net price is the gross divided by 1 + the rate. Dividing by 1.20 at 20% is not the same as taking 20% off."
            : "The gross price is the net multiplied by 1 + the rate. Displayed totals are rounded to cents.",
        ),
      ],
    }
  },
})
