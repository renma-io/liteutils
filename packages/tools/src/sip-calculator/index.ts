import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

export default defineCompute(meta, {
  compute: (values) => {
    try {
      for (const [label, value] of [
        ["Monthly investment", values.monthly],
        ["Starting amount", values.initial],
        ["Time", values.years],
        ["Step-up", values.stepUp],
      ] as const) {
        if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be zero or more.`)
      }
      if (!Number.isFinite(values.rate) || values.rate <= -100) {
        throw new Error("The annual return must be greater than −100%.")
      }
      if (values.rate > 100) throw new Error("Use an annual return of at most 100%.")
      if (values.years > 100) throw new Error("Use a time of at most 100 years.")
      if (values.monthly === 0 && values.initial === 0) {
        throw new Error("Enter a monthly amount or a starting amount.")
      }
      const money = (value: number): string => fmt.currency(value, values.currency)
      const months = Math.round(values.years * 12)
      const monthlyRate = values.rate / 100 / 12
      let balance = values.initial
      let invested = values.initial
      let contribution = values.monthly
      const rows: Array<ReadonlyArray<string>> = [
        [fmt.number(0, 2), money(invested), money(balance), money(0)],
      ]
      for (let month = 1; month <= months; month += 1) {
        if (month > 1 && (month - 1) % 12 === 0) {
          contribution *= 1 + values.stepUp / 100
        }
        balance = (balance + contribution) * (1 + monthlyRate)
        invested += contribution
        if (!Number.isFinite(balance) || !Number.isFinite(invested)) {
          throw new Error("Those figures are too large to calculate.")
        }
        if (month % 12 === 0 || month === months) {
          rows.push([
            fmt.number(month / 12, 2),
            money(invested),
            money(balance),
            money(balance - invested),
          ])
        }
      }
      return {
        primaryText: money(balance),
        blocks: [
          B.metric("Maturity value", money(balance), {
            caption: `${fmt.number(months, 0)} months · ${fmt.number(values.rate, 4)}% a year`,
          }),
          B.stats([
            ["Invested", money(invested)],
            ["Returns", money(balance - invested)],
            ["Months", fmt.number(months, 0)],
            ["First monthly amount", money(values.monthly)],
            ["Final monthly amount", money(months === 0 ? values.monthly : contribution)],
          ]),
          B.table(
            [
              { label: "Year", align: "end" },
              { label: "Invested", align: "end" },
              { label: "Balance", align: "end" },
              { label: "Returns", align: "end" },
            ],
            rows,
            { title: "Yearly progress", csvName: "sip-progress.csv" },
          ),
          B.notice(
            "info",
            "A steady-rate projection.",
            "The monthly amount is added at the start of each month and the whole balance grows at the monthly rate. Real returns vary, so use this as a planning range, not a forecast.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the SIP figures.",
            cause instanceof Error
              ? cause.message
              : "The investment projection could not be calculated.",
          ),
        ],
      }
    }
  },
})
