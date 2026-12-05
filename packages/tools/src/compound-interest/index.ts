import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const PERIODS = { yearly: 1, quarterly: 4, monthly: 12, daily: 365 } as const

export default defineCompute(meta, {
  compute: (v) => {
    const n = PERIODS[v.compounding]
    const perPeriodDeposit = v.depositEvery === "month" ? (v.deposit * 12) / n : v.deposit / n
    let balance = v.principal
    let paidIn = v.principal
    const years: Array<string> = []
    const paidSeries: Array<number> = []
    const interestSeries: Array<number> = []
    for (let year = 1; year <= v.years; year += 1) {
      for (let p = 0; p < n; p += 1) {
        balance = balance * (1 + v.rate / 100 / n) + perPeriodDeposit
        paidIn += perPeriodDeposit
      }
      years.push(`Y${year}`)
      paidSeries.push(paidIn)
      interestSeries.push(balance - paidIn)
    }
    const apy = (1 + v.rate / 100 / n) ** n - 1
    return {
      primaryText: fmt.currency(balance, "USD"),
      blocks: [
        B.metric(`Balance after ${v.years} years`, fmt.currency(balance, "USD")),
        B.stats([
          ["You put in", fmt.currency(paidIn, "USD")],
          ["Interest earned", fmt.currency(balance - paidIn, "USD")],
          ["Effective annual rate", fmt.percent(apy, 3)],
        ]),
        B.chart({
          title: "Where the balance comes from",
          type: "stacked-bar",
          categories: years,
          series: [
            { label: "Paid in", values: paidSeries },
            { label: "Interest", values: interestSeries },
          ],
          format: "currency",
          currency: "USD",
        }),
        B.table(
          [
            { label: "Year" },
            { label: "Paid in", align: "end" },
            { label: "Interest", align: "end" },
            { label: "Balance", align: "end" },
          ],
          years.map((y, i) => [
            y,
            fmt.currency(paidSeries[i]!, "USD"),
            fmt.currency(interestSeries[i]!, "USD"),
            fmt.currency(paidSeries[i]! + interestSeries[i]!, "USD"),
          ]),
          { csvName: "compound-interest.csv" },
        ),
      ],
    }
  },
})
