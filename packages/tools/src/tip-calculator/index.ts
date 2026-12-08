import { B, defineCompute, fmt, type Block } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const RATES = [10, 15, 18, 20, 25] as const

const money = (value: number): string => fmt.currency(value, "USD")

const percent = (value: number): string => `${Math.round(value * 100) / 100}%`

const invalid = (title: string, body: string): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [B.notice("error", title, body)],
})

const totalsFor = (
  bill: number,
  tipPercent: number,
  roundUp: boolean,
): {
  readonly tip: number
  readonly total: number
} => {
  const rawTotal = bill + (bill * tipPercent) / 100
  if (!roundUp) return { tip: (bill * tipPercent) / 100, total: rawTotal }
  const total = Math.ceil(rawTotal - 1e-9)
  return { tip: total - bill, total }
}

export default defineCompute(meta, {
  compute: (values) => {
    if (!Number.isFinite(values.bill) || values.bill < 0) {
      return invalid("Enter a bill of zero or more.", "The bill cannot be negative.")
    }
    if (!Number.isFinite(values.tipPercent) || values.tipPercent < 0 || values.tipPercent > 100) {
      return invalid(
        "Enter a tip between 0% and 100%.",
        "A tip outside that range is not a normal bill split.",
      )
    }
    if (!Number.isFinite(values.people) || values.people < 1) {
      return invalid("At least one person must pay.", "Set Split between to 1 or more.")
    }
    const people = Math.max(1, Math.round(values.people))
    const { tip, total } = totalsFor(values.bill, values.tipPercent, values.roundUp)
    const perPerson = total / people
    const tipPerPerson = tip / people
    const effective = values.bill > 0 ? (tip / values.bill) * 100 : 0
    return {
      primaryText: money(perPerson),
      blocks: [
        B.metric("Per person", money(perPerson), {
          caption: `${money(total)} total · ${money(tip)} tip · ${people} ${people === 1 ? "person" : "people"}${values.roundUp ? " · rounded up" : ""}`,
        }),
        B.stats([
          ["Bill", money(values.bill)],
          ["Tip", money(tip)],
          ["Total", money(total)],
          ["Per person", money(perPerson)],
          ["Tip per person", money(tipPerPerson)],
          ["Effective tip", percent(effective)],
        ]),
        B.table(
          [
            { label: "Tip rate", align: "end" },
            { label: "Tip", align: "end" },
            { label: "Total", align: "end" },
            { label: "Per person", align: "end" },
          ],
          RATES.map((rate) => {
            const result = totalsFor(values.bill, rate, values.roundUp)
            return [
              `${rate}%`,
              money(result.tip),
              money(result.total),
              money(result.total / people),
            ]
          }),
          { title: "Common tip rates for this bill", csvName: "tip-rates.csv" },
        ),
      ],
    }
  },
})
