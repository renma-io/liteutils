import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const percentText = (value: number): string => `${fmt.number(value, 2)}%`

const error = (title: string, body: string) => ({
  blocks: [B.notice("error" as const, title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    if (!Number.isFinite(values.bill) || values.bill <= 0) {
      return error("Check the bill.", "Enter a bill amount above zero.")
    }
    if (!Number.isFinite(values.tipPercent) || values.tipPercent < 0) {
      return error("Check the tip.", "The tip percentage cannot be negative.")
    }
    if (!Number.isFinite(values.taxPercent) || values.taxPercent < 0) {
      return error("Check the tax.", "The tax percentage cannot be negative.")
    }
    if (values.tipPercent > 100 || values.taxPercent > 100) {
      return error("Check the percentages.", "Keep the tip and tax percentages at 100% or less.")
    }
    const people = Math.round(values.people)
    if (!Number.isFinite(people) || people < 1) {
      return error("Check the people.", "Enter at least one person.")
    }

    const tax = values.bill * (values.taxPercent / 100)
    const tip = values.bill * (values.tipPercent / 100)
    const total = values.bill + tax + tip
    const perPerson = total / people
    const tipPerPerson = tip / people

    return {
      primaryText: `${fmt.currency(perPerson, "USD")} per person · ${fmt.currency(total, "USD")} total`,
      blocks: [
        B.metric("Per person", fmt.currency(perPerson, "USD"), {
          caption: `${people} ${people === 1 ? "person" : "people"} · ${fmt.currency(total, "USD")} total`,
        }),
        B.stats([
          ["Bill", fmt.currency(values.bill, "USD")],
          ["Tax", `${fmt.currency(tax, "USD")} (${percentText(values.taxPercent)})`],
          ["Tip", `${fmt.currency(tip, "USD")} (${percentText(values.tipPercent)})`],
          ["Total", fmt.currency(total, "USD")],
          ["Tip per person", fmt.currency(tipPerPerson, "USD")],
        ]),
        ...(values.taxPercent > 0
          ? [
              B.notice(
                "info",
                "Tip is calculated on the bill before tax.",
                "Tax is added to the total separately, so changing the tax rate does not change the tip.",
              ),
            ]
          : []),
      ],
    }
  },
})
